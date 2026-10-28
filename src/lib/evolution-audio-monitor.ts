import "server-only";

import nodemailer from "nodemailer";
import { ADMIN_EMAIL } from "@/lib/plan-limits";
import { getAppBaseUrl } from "@/lib/app-url";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  AUDIO_MONITOR_STUCK_MINUTES,
  AUDIO_MONITOR_WINDOW_HOURS,
  evaluateAudioMonitor,
  type AudioMonitorSnapshot,
  type AudioMonitorVerdict,
} from "@/lib/evolution-audio-monitor-rules";

export {
  AUDIO_MONITOR_FAIL_RATE_PCT,
  AUDIO_MONITOR_MIN_SAMPLE,
  AUDIO_MONITOR_STUCK_MINUTES,
  AUDIO_MONITOR_WINDOW_HOURS,
  evaluateAudioMonitor,
  type AudioMonitorSnapshot,
  type AudioMonitorVerdict,
} from "@/lib/evolution-audio-monitor-rules";

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

/** Coleta métricas de geração de áudio (somente leitura). */
export async function collectAudioMonitorSnapshot(): Promise<AudioMonitorSnapshot> {
  const since = new Date(Date.now() - AUDIO_MONITOR_WINDOW_HOURS * 60 * 60 * 1000);
  const stuckCutoff = new Date(Date.now() - AUDIO_MONITOR_STUCK_MINUTES * 60 * 1000);

  const [succeeded, failed, queued, processing, stuckRows, failedRows] = await Promise.all([
    prisma.evolutionProcessingJob.count({
      where: { status: "SUCCEEDED", createdAt: { gte: since } },
    }),
    prisma.evolutionProcessingJob.count({
      where: { status: "FAILED", createdAt: { gte: since } },
    }),
    prisma.evolutionProcessingJob.count({
      where: { status: "QUEUED", createdAt: { gte: since } },
    }),
    prisma.evolutionProcessingJob.count({
      where: { status: "PROCESSING", createdAt: { gte: since } },
    }),
    prisma.evolutionProcessingJob.findMany({
      where: {
        status: { in: ["QUEUED", "PROCESSING"] },
        createdAt: { lt: stuckCutoff },
      },
      orderBy: { createdAt: "asc" },
      take: 20,
      select: {
        id: true,
        status: true,
        createdAt: true,
        user: { select: { email: true } },
      },
    }),
    prisma.evolutionProcessingJob.findMany({
      where: { status: "FAILED", createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        errorMessage: true,
        user: { select: { email: true } },
      },
    }),
  ]);

  const total = succeeded + failed;
  return {
    windowHours: AUDIO_MONITOR_WINDOW_HOURS,
    succeeded,
    failed,
    queued,
    processing,
    failRatePct: total > 0 ? Math.round((failed / total) * 1000) / 10 : 0,
    stuck: stuckRows.map((row) => ({
      jobId: row.id,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      ageMinutes: Math.round((Date.now() - row.createdAt.getTime()) / 60000),
      email: maskEmail(row.user?.email ?? null),
    })),
    failures: failedRows.map((row) => ({
      jobId: row.id,
      email: maskEmail(row.user?.email ?? null),
      createdAt: row.createdAt.toISOString(),
      error: row.errorMessage,
    })),
  };
}

export function buildAudioMonitorMessage(verdict: AudioMonitorVerdict): string {
  const s = verdict.snapshot;
  const base = getAppBaseUrl().replace(/\/$/, "");
  const lines = [
    "Alerta — geração de áudio (AI.Evolui)",
    "",
    `Motivo: ${verdict.reasons.join(" · ")}`,
    "",
    `Janela: últimas ${s.windowHours}h`,
    `Concluídas: ${s.succeeded}`,
    `Falhadas: ${s.failed}`,
    `Taxa de falha: ${s.failRatePct}%`,
    `Na fila: ${s.queued} · Em processamento: ${s.processing}`,
    s.stuck.length
      ? `\nJobs presos:\n${s.stuck
          .map((j) => `- ${j.jobId} (${j.status}, ${j.ageMinutes} min, ${j.email ?? "conta desconhecida"})`)
          .join("\n")}`
      : null,
    s.failures.length
      ? `\nÚltimas falhas:\n${s.failures
          .map((f) => `- ${f.jobId} (${f.email ?? "conta desconhecida"}): ${f.error ?? "sem detalhe"}`)
          .join("\n")}`
      : null,
    "",
    `Painel: ${base}/admin`,
  ].filter((line): line is string => line !== null);

  return lines.join("\n");
}

function resolveAlertRecipients(): string {
  return (
    process.env.AUDIO_ALERT_EMAIL?.trim() ||
    process.env.CRM_ALERT_EMAIL?.trim() ||
    process.env.SAC_EMAIL?.trim() ||
    ADMIN_EMAIL
  );
}

/** Envia por e-mail (Gmail/EMAIL_USER) e/ou Telegram, se configurados. Fail-open. */
export async function sendAudioMonitorAlert(
  verdict: AudioMonitorVerdict,
): Promise<{ email: boolean; telegram: boolean }> {
  const text = buildAudioMonitorMessage(verdict);
  const result = { email: false, telegram: false };

  const emailUser = process.env.EMAIL_USER?.trim();
  const emailPass = process.env.EMAIL_PASS?.trim();
  if (emailUser && emailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: emailUser, pass: emailPass },
      });
      await transporter.sendMail({
        from: `"AI.Evolui Monitor" <${emailUser}>`,
        to: resolveAlertRecipients(),
        subject: `[ÁUDIO] ${verdict.reasons[0] ?? "Falha na geração de áudio"}`,
        text,
        html: `<pre style="font-family: ui-monospace, monospace; white-space: pre-wrap; font-size: 14px; line-height: 1.5;">${text.replace(/</g, "&lt;")}</pre>`,
      });
      result.email = true;
    } catch (err) {
      logger.error("Audio monitor: envio de e-mail falhou", {
        feature: "evolution-audio-monitor",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChat = process.env.TELEGRAM_ALERT_CHAT_ID?.trim();
  if (tgToken && tgChat) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: tgChat, text: text.slice(0, 4096) }),
      });
      result.telegram = res.ok;
    } catch (err) {
      logger.error("Audio monitor: envio Telegram falhou", {
        feature: "evolution-audio-monitor",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (!result.email && !result.telegram) {
    logger.warn("Audio monitor: nenhum canal de alerta configurado", {
      feature: "evolution-audio-monitor",
      reasons: verdict.reasons,
    });
  }
  return result;
}

/** Junta coleta + avaliação + envio. */
export async function runAudioGenerationMonitor(options: { notify?: boolean } = {}) {
  const verdict = evaluateAudioMonitor(await collectAudioMonitorSnapshot());
  if (!verdict.alert) {
    logger.info("Audio monitor: sem anomalias", {
      feature: "evolution-audio-monitor",
      ok: verdict.snapshot.succeeded,
      fail: verdict.snapshot.failed,
    });
    return { ...verdict, sent: { email: false, telegram: false } };
  }

  logger.warn("Audio monitor: anomalia detectada", {
    feature: "evolution-audio-monitor",
    reasons: verdict.reasons,
  });

  const sent = options.notify === false ? { email: false, telegram: false } : await sendAudioMonitorAlert(verdict);
  return { ...verdict, sent };
}
