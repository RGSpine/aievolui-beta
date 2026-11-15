import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1AiAuth } from "@/lib/api-v1/response";
import {
  classifyReportByKeywords,
  runAgendaReport,
  type AgendaReportKind,
} from "@/lib/agenda-reports";
import {
  ALLOWED_AUDIO_MIME,
  MAX_AUDIO_BYTES,
  resolveAudioMime,
} from "@/lib/evolution-hybrid";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { canUseAgendaReports } from "@/lib/plan-limits";
import { DEFAULT_SCHEDULE_TIMEZONE } from "@/lib/schedule-temporal-parse";
import { extractAgendaReportKindFromAudio } from "@/lib/scheduling-report-ai-extract";

export const maxDuration = 120;

const ReportFormSchema = z.object({
  mode: z.enum(["audio", "text"]),
  text: z.string().max(500).optional(),
});

function isRunnableKind(kind: AgendaReportKind): kind is Exclude<AgendaReportKind, "unknown"> {
  return kind !== "unknown";
}

/** Relatório curto da agenda por texto ou áudio (Premium+). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1AiAuth(request, "api/v1/agenda/report");
  if (!auth.ok) return auth.response;

  if (
    !canUseAgendaReports(
      auth.ctx.dbUser.plan,
      auth.ctx.email,
      auth.ctx.dbUser.isInfluencer,
    )
  ) {
    return apiV1Error(
      "PLAN_REQUIRED",
      "Relatórios de agenda por voz estão disponíveis no plano Premium. Faça upgrade para continuar.",
      403,
    );
  }

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiV1Error("INVALID_BODY", "FormData inválido.", 400);
  }

  const parsedForm = ReportFormSchema.safeParse({
    mode: formData.get("mode"),
    text: formData.get("text") ?? undefined,
  });
  if (!parsedForm.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsedForm.error.issues.map((i) => i.message).join("; "),
      400,
    );
  }

  const { mode, text } = parsedForm.data;
  let reportKind: AgendaReportKind = "unknown";
  let transcript: string | null = null;

  if (mode === "text") {
    const trimmed = (text ?? "").trim();
    if (!trimmed) {
      return apiV1Error("INVALID_INPUT", "Texto da pergunta vazio.", 400);
    }
    reportKind = classifyReportByKeywords(trimmed) ?? "unknown";
    transcript = trimmed;
  } else {
    const audioFile = formData.get("audio");
    if (!(audioFile instanceof File) || audioFile.size === 0) {
      return apiV1Error("INVALID_INPUT", "Áudio não enviado.", 400);
    }
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return apiV1Error("INVALID_INPUT", "Áudio excede 40 MB.", 400);
    }
    const mime = resolveAudioMime(audioFile);
    if (!ALLOWED_AUDIO_MIME.has(mime)) {
      return apiV1Error("INVALID_INPUT", `Tipo de áudio não permitido: ${mime}`, 400);
    }
    const buf = Buffer.from(await audioFile.arrayBuffer());
    const extracted = await extractAgendaReportKindFromAudio({
      audioBase64: buf.toString("base64"),
      mimeType: mime,
    });
    if (!extracted.ok) {
      return apiV1Error("AI_FAILED", extracted.error, 502);
    }
    reportKind = extracted.reportKind;
    transcript = extracted.transcript ?? null;
    if (reportKind === "unknown" && transcript) {
      const kw = classifyReportByKeywords(transcript);
      if (kw) reportKind = kw;
    }
  }

  if (!isRunnableKind(reportKind)) {
    return apiV1Ok({
      recognized: false,
      reportKind,
      answer:
        "Não reconheci a pergunta. Ex.: quantos pacientes amanhã, quais os nomes, quantos atendi na última semana.",
      transcript,
    });
  }

  const answer = await runAgendaReport(
    auth.ctx.dbUser.id,
    reportKind,
    DEFAULT_SCHEDULE_TIMEZONE,
  );

  return apiV1Ok({
    recognized: true,
    reportKind,
    answer,
    transcript,
  });
}
