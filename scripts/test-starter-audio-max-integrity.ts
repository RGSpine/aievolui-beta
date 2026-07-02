/**
 * Teste de integridade para fluxo de evolução com áudio até ao limite do plano Profissional (paciente fictício).
 *
 * O que faz (sempre, sem custo de API):
 * - Confirma limites STARTER em `plan-limits` e usa `maxAudioMinutes` como duração do WAV de teste.
 * - Gera WAV PCM silencioso mono na duração máxima do STARTER a 8 kHz (tamanho proporcional aos minutos).
 * - Confirma tamanho < teto da rota (40 MB) e duração ≤ limite do plano em segundos.
 *
 * Opcional (custo / quota Gemini):
 *   RUN_GEMINI_SMOKE=1 — envia ~45 s do mesmo tipo de WAV ao Flash e pede uma linha de texto.
 *   RUN_GEMINI_FULL_PLAN_MAX=1 — envia o WAV completo até ao limite STARTER (demorado conforme minutos; use só com quota confortável).
 *
 * Uso (na raiz do repo):
 *   npm run test:audio-starter-max
 *   RUN_GEMINI_SMOKE=1 npm run test:audio-starter-max
 *
 * O script carrega `.env` automaticamente. Não use `export GEMINI_API_KEY=...` com
 * reticências literais — isso define a chave como os três caracteres "." e a API devolve API_KEY_INVALID.
 * Se já exportou um valor errado na sessão: `unset GEMINI_API_KEY` e volte a correr.
 */

import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { getPlanLimits } from "../src/lib/plan-limits";
import { buildSilentPcmWavBuffer } from "./lib/silent-wav";

const MAX_AUDIO_BYTES_ROUTE = 40 * 1024 * 1024;
const FICTITIOUS_PATIENT_HINT =
  "Paciente fictício de teste: Ana Teste, 42 anos, dor lombar inespecífica (cenário só para validação de pipeline).";

async function maybeGeminiSmoke(shortWav: Buffer, fullWav: Buffer, durationSec: number) {
  const full = process.env.RUN_GEMINI_FULL_PLAN_MAX === "1";
  const smoke = process.env.RUN_GEMINI_SMOKE === "1" || full;
  if (!smoke) {
    console.log("\n[Dica] Defina RUN_GEMINI_SMOKE=1 e GEMINI_API_KEY para fumaça rápida com Gemini Flash.");
    return;
  }
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!key) {
    console.warn(
      "\n[AVISO] RUN_GEMINI_SMOKE ativo mas GEMINI_API_KEY ausente no ambiente.\n" +
        "        O script carrega `.env` na raiz; confirme que o ficheiro existe e contém GEMINI_API_KEY=…\n" +
        "        Se definiu no shell um valor errado, execute: unset GEMINI_API_KEY",
    );
    return;
  }
  if (key === "..." || key.length < 30) {
    console.warn(
      "\n[AVISO] GEMINI_API_KEY parece inválida (demasiado curta ou literal «...»).\n" +
        "        Remova exports errados: unset GEMINI_API_KEY && npm run test:audio-starter-max",
    );
    return;
  }

  const { getGeminiFastModel } = await import("../src/lib/gemini");
  const model = getGeminiFastModel();
  const payload = full ? fullWav : shortWav;
  const label = full ? `${Math.round(durationSec / 60)} min (completo, limite STARTER)` : "~45 s (fumaça)";
  console.log(`\n[Gemini] A enviar WAV ${label} (${(payload.length / (1024 * 1024)).toFixed(2)} MB) ao modelo Flash…`);

  const t0 = Date.now();
  const result = await model.generateContent({
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `${FICTITIOUS_PATIENT_HINT}\n\nResponda numa única frase em português: o áudio parece silêncio ou contém fala audível?`,
          },
          {
            inlineData: {
              mimeType: "audio/wav",
              data: payload.toString("base64"),
            },
          },
        ],
      },
    ],
  });
  const text = result.response.text()?.trim() ?? "";
  const ms = Date.now() - t0;
  console.log(`[Gemini] OK em ${(ms / 1000).toFixed(1)}s — resposta (recorte): ${text.slice(0, 200)}${text.length > 200 ? "…" : ""}`);
}

async function main() {
  loadEnvFromProjectRoot();
  console.log("=== Teste áudio — plano Profissional (integridade, duração = limite do plano) ===\n");

  const starter = getPlanLimits("PROFISSIONAL", null, false);
  const maxSec = starter.maxAudioMinutes * 60;
  const durationSec = maxSec;
  console.log(`[Plano] STARTER: maxAudioMinutes = ${starter.maxAudioMinutes} (${maxSec}s)`);
  if (durationSec <= 0) {
    throw new Error("maxAudioMinutes STARTER inválido.");
  }

  console.log(`\n[WAV] A gerar silêncio PCM ${durationSec}s, 8000 Hz, mono, 16-bit…`);
  const tGen = Date.now();
  const wavFull = buildSilentPcmWavBuffer(durationSec, 8000, 1, 16);
  console.log(`[WAV] Gerado em ${((Date.now() - tGen) / 1000).toFixed(1)}s — tamanho ${(wavFull.length / (1024 * 1024)).toFixed(2)} MB`);

  if (wavFull.length > MAX_AUDIO_BYTES_ROUTE) {
    throw new Error(
      `Ficheiro ${wavFull.length} bytes excede MAX_AUDIO_BYTES da API (${MAX_AUDIO_BYTES_ROUTE}).`,
    );
  }

  const outDir = join(process.cwd(), "test-fixtures");
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }
  const outPath = join(outDir, `silent-starter-${starter.maxAudioMinutes}min-test.wav`);
  writeFileSync(outPath, wavFull);
  console.log(`[WAV] Escrito em ${outPath}`);

  const wav45 = buildSilentPcmWavBuffer(45, 8000, 1, 16);
  await maybeGeminiSmoke(wav45, wavFull, durationSec);

  console.log("\n=== Concluído sem erros ===");
}

main().catch((e) => {
  console.error("[FALHA]", e);
  process.exit(1);
});
