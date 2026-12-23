#!/usr/bin/env tsx
/**
 * TESTE DE FUMAÇA — gravação de consulta longa (B2C) sem tocar no banco.
 *
 * Valida a peça que mais pode falhar na consulta de amanhã: o fatiamento e a
 * transcrição em JANELAS. Não grava nada, não cria `ClinicalSummary`, não
 * precisa de usuário logado.
 *
 * Uso:
 *   npm run test:b2c-long-recording
 *   npm run test:b2c-long-recording -- --seconds=600 --gemini
 *   npm run test:b2c-long-recording -- --gemini --with-speech
 *
 * Flags:
 *   --seconds=N     duração do áudio sintético (default 300)
 *   --sample-rate=N taxa do WAV sintético (default 16000; menor = arquivo menor)
 *   --gemini        chama o Gemini e imprime a transcrição (gasta tokens)
 *   --with-speech   sintetiza fala via ElevenLabs (ELEVENLABS_API_KEY) para o
 *                   Gemini transcrever algo real; sem a chave, cai para tom
 *   --out=PATH      grava o áudio sintético para você testar no celular
 *
 * O que o script confere SEMPRE:
 *   1. o plano de janelas cobre todos os bytes, sem buracos;
 *   2. o número de janelas fica dentro do teto (`MAX_TRANSCRIBE_WINDOWS`);
 *   3. o tamanho do arquivo respeita `MAX_B2C_AUDIO_BYTES`.
 */
import { writeFileSync } from "node:fs";
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { buildSilentPcmWavBuffer } from "./lib/silent-wav";
import {
  MAX_TRANSCRIBE_WINDOWS,
  planAudioWindows,
  transcribeLongConsultation,
} from "../src/lib/b2c/patient-transcribe-chunks";
import { MAX_B2C_AUDIO_BYTES } from "../src/lib/b2c/schemas";

type Args = {
  seconds: number;
  sampleRate: number;
  gemini: boolean;
  withSpeech: boolean;
  out: string | null;
};

function parseArgs(argv: string[]): Args {
  const get = (name: string) =>
    argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? null;
  return {
    seconds: Number(get("seconds") ?? 300),
    sampleRate: Number(get("sample-rate") ?? 16000),
    gemini: argv.includes("--gemini"),
    withSpeech: argv.includes("--with-speech"),
    out: get("out"),
  };
}

const SCRIPT_PT = `
Doutor, eu vim aqui porque estou com uma dor no joelho direito há umas três semanas.
Começou depois que eu subi a escada do prédio, e piora quando eu fico muito tempo sentado.
De manhã o joelho fica travado uns dez minutos, depois melhora.
Eu tomo losartana de manhã, e metoprolol à noite.
Certo. Vamos fazer o seguinte: você vai fazer fisioterapia três vezes por semana,
e vamos pedir uma ressonância do joelho direito. Volte em trinta dias com a ressonância.
Reduza a caminhada para vinte minutos por dia nesse período.
E vamos medir a pressão em casa de manhã e à noite, anotar e trazer.
`.trim();

async function buildSpeechWav(
  durationSec: number,
  sampleRate: number,
): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (!apiKey || !voiceId) {
    console.warn(
      "--with-speech sem ELEVENLABS_API_KEY/ELEVENLABS_VOICE_ID → usando tom sintético.",
    );
    return buildSilentPcmWavBuffer(durationSec, sampleRate);
  }
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=pcm_${sampleRate}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "content-type": "application/json",
        accept: "audio/pcm",
      },
      body: JSON.stringify({ text: SCRIPT_PT, model_id: "eleven_multilingual_v2" }),
    },
  );
  if (!res.ok) {
    console.warn(`ElevenLabs respondeu ${res.status} → usando tom sintético.`);
    return buildSilentPcmWavBuffer(durationSec, sampleRate);
  }
  const pcm = Buffer.from(await res.arrayBuffer());
  const chunk = Buffer.alloc(Math.round(0.5 * sampleRate) * 2);
  const parts: Buffer[] = [];
  let written = 0;
  const target = durationSec * sampleRate * 2;
  while (written < target) {
    const piece = pcm.subarray(0, Math.min(pcm.byteLength, target - written));
    parts.push(piece);
    parts.push(chunk);
    written += piece.byteLength + chunk.byteLength;
  }
  const raw = Buffer.concat(parts).subarray(0, target);
  const header = buildSilentPcmWavBuffer(0.001, sampleRate).subarray(0, 44);
  header.writeUInt32LE(36 + raw.byteLength, 4);
  header.writeUInt32LE(raw.byteLength, 40);
  return Buffer.concat([header, raw]);
}

async function main() {
  loadEnvFromProjectRoot();
  const args = parseArgs(process.argv.slice(2));
  if (!Number.isFinite(args.seconds) || args.seconds <= 0) {
    throw new Error("--seconds inválido");
  }

  console.log(`\n▶ Áudio sintético: ${args.seconds}s @ ${args.sampleRate} Hz`);
  const buffer = args.withSpeech
    ? await buildSpeechWav(args.seconds, args.sampleRate)
    : buildSilentPcmWavBuffer(args.seconds, args.sampleRate);

  const sizeMb = (buffer.byteLength / (1024 * 1024)).toFixed(1);
  console.log(`  Tamanho: ${sizeMb} MB`);

  const windows = planAudioWindows(buffer.byteLength);
  console.log(`  Janelas planejadas: ${windows.length}`);

  // 1. Cobertura contígua.
  let cursor = 0;
  for (const [i, w] of windows.entries()) {
    if (w.start !== cursor) throw new Error(`Buraco entre janelas na posição ${i}`);
    if (w.end <= w.start) throw new Error(`Janela vazia na posição ${i}`);
    cursor = w.end;
  }
  if (cursor !== buffer.byteLength) {
    throw new Error(
      `Janelas não cobrem o arquivo: ${cursor} de ${buffer.byteLength} bytes`,
    );
  }
  console.log("  ✓ janelas contíguas e cobrindo todos os bytes");

  // 2. Teto de janelas.
  if (windows.length > MAX_TRANSCRIBE_WINDOWS) {
    throw new Error(`Excedeu o teto de ${MAX_TRANSCRIBE_WINDOWS} janelas`);
  }
  console.log(`  ✓ dentro do teto de ${MAX_TRANSCRIBE_WINDOWS} janelas`);

  // 3. Tamanho aceito pela rota.
  if (buffer.byteLength > MAX_B2C_AUDIO_BYTES) {
    throw new Error(
      `Arquivo (${sizeMb} MB) excede MAX_B2C_AUDIO_BYTES (${(
        MAX_B2C_AUDIO_BYTES /
        (1024 * 1024)
      ).toFixed(0)} MB) — em produção a rota rejeitaria.`,
    );
  }
  console.log("  ✓ dentro do limite de upload da rota");

  if (args.out) {
    writeFileSync(args.out, buffer);
    console.log(`  Áudio salvo em ${args.out}`);
  }

  if (args.gemini) {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      console.warn("  ✗ GEMINI_API_KEY ausente — pulando transcrição.");
      return;
    }
    console.log("\n▶ Transcrevendo em janelas (gasta tokens)...");
    const started = Date.now();
    const result = await transcribeLongConsultation({
      mimeType: "audio/wav",
      buffer,
      durationSec: args.seconds,
      expectedSpeakers: 2,
    });
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`  Janelas transcritas: ${result.windows} em ${elapsed}s`);
    console.log(`  Segundos de áudio estimados: ${result.estimatedAudioSeconds}`);
    console.log(`  Transcrição (${result.text.length} chars):`);
    console.log(
      result.text.trim()
        ? result.text.slice(0, 2000)
        : "  (vazio — esperado para tom/silêncio; use --with-speech para fala real)",
    );
  } else {
    console.log("\n(Adicione --gemini para transcrever de verdade.)");
  }

  console.log("\n✓ Fumaça de gravação longa concluída.\n");
}

main().catch((error) => {
  console.error(`\n✗ Falhou: ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
});
