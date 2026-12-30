/**
 * Smoke e2e do caminho de IA da evolução por áudio curto (ponta a ponta do lote
 * menos o upload HTTP, que é coberto pela UI).
 *
 * Fluxo exercitado, com o MESMO código de produção:
 *   1. transcrição literal    → transcribeEvolutionAudioWithGeminiFlash
 *   2. estruturação do JSON   → structureEvolutionJsonFromParts
 *   3. validação clínica      → llmEvolutionCoreFieldsSchema + normalizeLlmEvolutionCoreFields
 *   4. fallback single-shot   → generateContentSafeWithModelFallback (caminho de
 *      `generateEvolution` em src/app/actions/ai.ts)
 *
 * O "áudio curto" é sintetizado localmente (WAV 16 kHz mono, ~75 s de fala em
 * PT-BR, ver fixtures/short-evolution-audio-case.ts) — nenhum dado de paciente
 * real sai da máquina.
 *
 * Uso (precisa de GEMINI_API_KEY e, opcionalmente, DEEPSEEK_API_KEY):
 *   node --env-file=.env --import tsx scripts/smoke/evolution-audio.e2e.mts
 *
 * NOTA (dez/2026): a síntese via TTS do AI Studio estoura a cota gratuita
 * (HTTP 429) com frequência. Para validar a migração Gemini sem rede de TTS,
 * use `scripts/smoke/gemini-audio-path.e2e.mts`, que exercita o MESMO caminho
 * de código com um WAV local. Este script fica para quando houver cota TTS.
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Part } from "@google/generative-ai";
import type { ShortAudioCase } from "./fixtures/short-evolution-audio-case";

let SHORT_AUDIO_CASE: ShortAudioCase;

const SAMPLE_RATE = 16_000;
const TTS_MODEL = process.env.SMOKE_TTS_MODEL || "gemini-3.8-flash-tts";
const NARRATORS = [
  "Algenib",
  "Charon",
  "Umbriel",
  "Kore",
  "Puck",
  "Fenrir",
  "Leda",
  "Sadachbia",
  "Zubenelgenubi",
  "Achernar",
] as const;

function step(n: number, title: string) {
  console.log(`\n=== ${n}. ${title} ${"=".repeat(Math.max(0, 50 - title.length))}`);
}

function pcmToWav(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeAudio(): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY?.trim();
  assert.ok(key, "GEMINI_API_KEY ausente");

  const lines: string[] = [];
  for (let r = 0; r < SHORT_AUDIO_CASE.repeat; r++) {
    lines.push(...SHORT_AUDIO_CASE.narrative, ...SHORT_AUDIO_CASE.expansions);
  }

  // 1 trecho = 1 fonema/classe de cadência diferente (narradores alternados).
  const chunks: Buffer[] = [];
  for (let r = 0; r < SHORT_AUDIO_CASE.repeat; r++) {
    const offset = r * (SHORT_AUDIO_CASE.narrative.length + SHORT_AUDIO_CASE.expansions.length);
    for (let i = 0; i < SHORT_AUDIO_CASE.narrative.length + SHORT_AUDIO_CASE.expansions.length; i++) {
      const narrator = NARRATORS[(offset + i) % NARRATORS.length]!;
      const body = {
        model: TTS_MODEL,
        contents: [{ parts: [{ text: lines[offset + i]! }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: narrator } } },
        },
      };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent?key=${key}`,
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
      );
      if (!res.ok) throw new Error(`TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }>;
      };
      const b64 = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
      if (!b64) throw new Error("TTS sem áudio na resposta");
      const audioPart = Buffer.from(b64, "base64");
      // O TTS devolve WAV ou raw PCM linear16 24 kHz; se vier PCM, reamostra.
      chunks.push(
        audioPart.subarray(0, 2).toString() === "RI"
          ? audioPart
          : resampleLinear16(audioPart, Number(process.env.SMOKE_TTS_RATE || 24_000), SAMPLE_RATE),
      );
    }
  }

  const wav = chunks.every((c) => c.subarray(0, 2).toString() === "RI")
    ? concatWavs(chunks)
    : pcmToWav(Buffer.concat(chunks));
  return wav;
}

/** Reamostragem linear simples (24 kHz → 16 kHz) para PCM 16-bit mono. */
function resampleLinear16(pcm: Buffer, fromRate: number, toRate: number): Buffer {
  const ratio = toRate / fromRate;
  const inSamples = Math.floor(pcm.length / 2);
  const outSamples = Math.floor(inSamples * ratio);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const pos = i / ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, inSamples - 1);
    const frac = pos - i0;
    const s0 = pcm.readInt16LE(i0 * 2);
    const s1 = pcm.readInt16LE(i1 * 2);
    out.writeInt16LE(Math.round(s0 + (s1 - s0) * frac), i * 2);
  }
  return out;
}

/** Concatena WAVs de mesmo formato removendo os headers a partir do 2º. */
function concatWavs(wavs: Buffer[]): Buffer {
  const first = wavs[0]!;
  const dataStart = first.indexOf("data", 12, "ascii");
  assert.ok(dataStart > 0, "WAV sem chunk data");
  const pcmParts = wavs.map((w, idx) => (idx === 0 ? w.subarray(dataStart + 8) : w.subarray(w.indexOf("data", 12, "ascii") + 8)));
  return pcmToWav(Buffer.concat(pcmParts));
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY ausente — rode com --env-file=.env");
  }

  // Import dinâmico depois do env-file (os módulos leem process.env no import).
  ({ SHORT_AUDIO_CASE } = await import("./fixtures/short-evolution-audio-case"));
  const {
    transcribeEvolutionAudioWithGeminiFlash,
    structureEvolutionJsonFromParts,
  } = await import("@/lib/evolution-llm-fallback");
  const {
    generateContentSafeWithModelFallback,
    getAudioMultimodalModelIds,
  } = await import("@/lib/gemini");
  const {
    clinicalGenerationConfig,
    CLINICAL_STRICT_EXTRACTION_POLICY,
    llmEvolutionCoreFieldsSchema,
    normalizeLlmEvolutionCoreFields,
  } = await import("@/lib/clinical-harness");

  step(0, "Sintetizar áudio de teste (TTS)");
  const wav = await synthesizeAudio();
  const outPath = join("/tmp", `smoke-evolution-audio-${Date.now()}.wav`);
  writeFileSync(outPath, wav);
  const durationSec = Math.round(((wav.length - 44) / 2 / SAMPLE_RATE) * 10) / 10;
  console.log(`WAV: ${outPath} · ${(wav.length / 1024).toFixed(0)} KB · ~${durationSec}s`);

  const audioB64 = wav.toString("base64");
  const audioPart: Part = { inlineData: { data: audioB64, mimeType: "audio/wav" } };
  const factSheet = `Dados confirmados do paciente (para o bloco IDENTIFICACAO):\n- Nome: ${SHORT_AUDIO_CASE.patientName}\n- ${SHORT_AUDIO_CASE.patientFacts.join("\n- ")}`;

  step(1, "Transcrição literal (fase 1 — modelo econômico)");
  const t0 = Date.now();
  const transcript = await transcribeEvolutionAudioWithGeminiFlash(audioPart, 120_000);
  console.log(`OK em ${((Date.now() - t0) / 1000).toFixed(1)}s · ${transcript.length} chars`);
  console.log(`Trecho: ${transcript.slice(0, 180).replace(/\n/g, " ")}…`);
  assert.match(transcript, /quadril/i, "transcrição deveria conter 'quadril'");

  step(2, "Estruturação do JSON (fase 2)");
  const { result, modelUsed, responseModel } = await generateContentSafeWithModelFallback(
    {
      systemInstruction: `${CLINICAL_STRICT_EXTRACTION_POLICY}\n${factSheet}`,
      generationConfig: clinicalGenerationConfig({ maxOutputTokens: 8192 }),
    },
    [{ text: `Estruture a evolução a partir da transcrição:\n\n${transcript}` }],
    180_000,
    getAudioMultimodalModelIds(),
  );
  const raw = result.response.text();
  console.log(`JSON gerado por ${responseModel} (cadeia: ${modelUsed}) · ${raw.length} chars`);

  const jsonText = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const parsed = llmEvolutionCoreFieldsSchema.safeParse(JSON.parse(jsonText));
  assert.ok(parsed.success, `JSON fora do contrato: ${parsed.success ? "" : parsed.error.message.slice(0, 500)}`);
  const normalized = normalizeLlmEvolutionCoreFields(parsed.data as Record<string, unknown>);
  assert.ok(normalized.queixa.length > 0, "queixa vazia");
  console.log(
    `Campos preenchidos: ${Object.entries(normalized)
      .filter(([, v]) => typeof v === "string" && v.length > 0)
      .map(([k]) => k)
      .join(", ")}`,
  );
  console.log(`Queixa: ${normalized.queixa.slice(0, 160)}`);

  step(3, "Fallback single-shot de texto (caminho de generateEvolution sem áudio)");
  const single = await generateContentSafeWithModelFallback(
    { generationConfig: clinicalGenerationConfig({ maxOutputTokens: 4096 }) },
    [{ text: `${factSheet}\n\nResuma a queixa em uma frase e devolva o JSON {"queixa": "..."}.` }],
    120_000,
    getAudioMultimodalModelIds(),
  );
  const singleText = single.result.response.text();
  assert.ok(singleText.trim().length > 0);
  console.log(`OK por ${single.responseModel} · ${singleText.length} chars`);

  console.log("\n✅ Smoke de evolução por áudio concluído.");
}

main().catch((err) => {
  console.error("\n❌ Smoke falhou:", err);
  process.exitCode = 1;
});
