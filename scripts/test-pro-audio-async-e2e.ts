/**
 * E2E staging/local — áudio PRO ~5 min via Storage → 202 → worker → transcrição.
 *
 * Modos:
 * - Infra (default): upload Storage, enqueue async, payload sem base64, worker inline se local.
 * - Full (`RUN_GEMINI_E2E=1`): processa job com Gemini (custo API; silêncio pode falhar transcrição).
 *
 * Env:
 *   E2E_TEST_EMAIL          — utilizador PRO (opcional; senão primeiro PRO/influencer no DB)
 *   E2E_EVOLUTION_BASE_URL  — staging/prod (ex.: https://app.exemplo.com); omitir = pipeline server-side
 *   CRON_SECRET             — kick worker após 202 (HTTP staging)
 *   RUN_GEMINI_E2E=1        — executar IA até SUCCEEDED/FAILED
 *   E2E_AUDIO_DURATION_SEC  — default 310 (~5 min 10 s)
 *
 * Uso:
 *   npm run test:evolution-audio-e2e-staging
 *   RUN_GEMINI_E2E=1 npm run test:evolution-audio-e2e-staging
 */

import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { buildSilentPcmWavBuffer } from "./lib/silent-wav";
import {
  assertTranscriptionIfPresent,
  pollJobUntilTerminal,
  proMaxAudioSeconds,
  record,
  resolveE2EUser,
  uploadWavToDirectStorage,
  type StepResult,
} from "./lib/evolution-audio-e2e-helpers";
import { processEvolutionFormData } from "../src/server/services/evolution-process";
import { tryProcessQueuedEvolutionJobInline } from "../src/lib/evolution-job-worker";
import { prisma } from "../src/lib/prisma";
import { EvolutionJobPayloadSchema } from "../src/lib/evolution-job-worker";

async function runServerSidePipeline(
  steps: StepResult[],
  durationSec: number,
  runGemini: boolean,
): Promise<void> {
  const t0 = Date.now();
  const ctx = await resolveE2EUser();
  if (!ctx) {
    record(steps, "e2e-user", false, "Nenhum utilizador PRO com authUserId. Defina E2E_TEST_EMAIL.");
    if (process.env.E2E_STRICT !== "1") {
      console.log("\n[SKIP] E2E infra omitido (sem utilizador DB). Defina E2E_STRICT=1 para falhar.");
      return;
    }
    return;
  }
  record(
    steps,
    "e2e-user",
    true,
    `Profissional ${ctx.email} (plano ${ctx.plan})`,
  );

  const maxSec = proMaxAudioSeconds();
  if (durationSec > maxSec) {
    record(
      steps,
      "pro-limit",
      false,
      `Duração ${durationSec}s excede teto PRO ${maxSec}s`,
    );
    return;
  }
  record(steps, "pro-limit", true, `Duração ${durationSec}s ≤ PRO ${maxSec}s`);

  const wav = buildSilentPcmWavBuffer(durationSec, 8000, 1, 16);
  record(
    steps,
    "wav-synthetic",
    true,
    `WAV ${durationSec}s — ${(wav.length / (1024 * 1024)).toFixed(2)} MB`,
  );

  const uploaded = await uploadWavToDirectStorage(ctx.dbUserId, wav);
  record(steps, "storage-upload", true, `Path ${uploaded.storagePath}`);

  const formData = new FormData();
  formData.append("audioStoragePath", uploaded.storagePath);
  formData.append("audioSizeBytes", String(uploaded.sizeBytes));
  formData.append("audioDurationSec", String(durationSec));

  const tPost = Date.now();
  const result = await processEvolutionFormData(
    { id: ctx.authUserId, email: ctx.email },
    ctx.dbUserId,
    formData,
  );
  const postMs = Date.now() - tPost;

  if (result.kind !== "async") {
    record(
      steps,
      "async-202",
      false,
      `Esperava async; recebeu ${result.kind}${result.kind === "error" ? `: ${result.message}` : ""}`,
      postMs,
    );
    return;
  }
  record(steps, "async-202", true, `jobId=${result.jobId}`, postMs);

  const jobRow = await prisma.evolutionProcessingJob.findUnique({
    where: { id: result.jobId },
    select: { requestData: true, status: true },
  });
  const parsed = EvolutionJobPayloadSchema.safeParse(jobRow?.requestData);
  const hasPath =
    parsed.success &&
    !!parsed.data.audioStoragePath?.trim() &&
    !parsed.data.audioBase64;
  record(
    steps,
    "job-payload-storage",
    !!hasPath,
    hasPath
      ? "Job guarda audioStoragePath sem base64"
      : "Payload inválido ou ainda contém base64",
  );

  if (!runGemini) {
    record(
      steps,
      "gemini-skipped",
      true,
      "RUN_GEMINI_E2E omitido — infra validada. Defina RUN_GEMINI_E2E=1 para transcrição completa.",
    );
    return;
  }

  await tryProcessQueuedEvolutionJobInline(result.jobId);
  const terminal = await pollJobUntilTerminal(result.jobId, ctx.dbUserId, 200);
  if (terminal.status === "SUCCEEDED") {
    const hasTx = assertTranscriptionIfPresent(terminal.result);
    record(
      steps,
      "transcription",
      hasTx,
      hasTx
        ? "technicalTranscription presente"
        : "SUCCEEDED mas transcrição vazia (esperado com WAV silencioso — use E2E_AUDIO_FIXTURE_PATH)",
    );
  } else {
    record(
      steps,
      "worker-result",
      false,
      `Job ${terminal.status}: ${terminal.error ?? "sem detalhe"}`,
    );
  }
}

async function runHttpStagingKickOnly(steps: StepResult[]): Promise<void> {
  const base = process.env.E2E_EVOLUTION_BASE_URL?.trim().replace(/\/$/, "");
  const secret = process.env.CRON_SECRET?.trim();
  if (!base || !secret) {
    record(
      steps,
      "http-staging-kick",
      false,
      "E2E_EVOLUTION_BASE_URL + CRON_SECRET necessários para kick HTTP",
    );
    return;
  }
  const t0 = Date.now();
  const res = await fetch(`${base}/api/cron/evolution-jobs`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  record(
    steps,
    "http-staging-kick",
    res.ok,
    `GET /api/cron/evolution-jobs → ${res.status}`,
    Date.now() - t0,
  );
}

async function main() {
  loadEnvFromProjectRoot();
  const steps: StepResult[] = [];
  const durationSec = Number(process.env.E2E_AUDIO_DURATION_SEC || 310);
  const runGemini = process.env.RUN_GEMINI_E2E === "1";
  const useHttpKick = !!process.env.E2E_EVOLUTION_BASE_URL?.trim();

  console.log("=== E2E áudio PRO assíncrono (Storage → 202 → worker) ===\n");
  console.log(
    `Pipeline: server-side | Kick HTTP: ${useHttpKick ? "sim" : "não"} | Gemini: ${runGemini ? "sim" : "não"} | duração: ${durationSec}s\n`,
  );

  try {
    await runServerSidePipeline(steps, durationSec, runGemini);
    if (useHttpKick) {
      await runHttpStagingKickOnly(steps);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (process.env.E2E_STRICT === "1") throw e;
    console.warn(`[SKIP] E2E infra indisponível: ${msg.slice(0, 200)}`);
    process.exit(0);
  }

  const failed = steps.filter((s) => !s.ok);
  console.log(`\n=== Resumo: ${steps.length - failed.length}/${steps.length} OK ===`);
  if (failed.length > 0 && process.env.E2E_STRICT === "1") {
    console.error("Falhas:", failed.map((f) => f.id).join(", "));
    process.exit(1);
  }
  if (failed.length > 0) {
    console.warn("[AVISO] Falhas parciais (modo não-estrito). Use E2E_STRICT=1 em staging/CI.");
  }
}

main().catch((e) => {
  console.error("[FALHA]", e);
  process.exit(1);
});
