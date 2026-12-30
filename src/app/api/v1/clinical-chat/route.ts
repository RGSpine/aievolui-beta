import { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1AiAuth } from "@/lib/api-v1/response";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import { getClinicalChatEvidenceQuota } from "@/lib/clinical-chat/evidence-quota";
import { ESTER_PREMIUM_ERROR } from "@/lib/clinical-chat/ester-branding";
import { runClinicalChatRequest } from "@/lib/clinical-chat/run-clinical-chat";
import {
  ALLOWED_AUDIO_MIME,
  MAX_AUDIO_BYTES,
  resolveAudioMime,
} from "@/lib/evolution-hybrid";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { logger } from "@/lib/logger";
import {
  canUsePatientClinicalChat,
  formatAudioLimitPhrase,
  getPlanLimits,
} from "@/lib/plan-limits";

export const maxDuration = 300;

const JsonSchema = z.object({
  patientId: z.string().uuid(),
  text: z.string().max(4000).optional().nullable(),
});

const FormSchema = z.object({
  patientId: z.string().uuid(),
  text: z.string().max(4000).optional().nullable(),
  audioDurationSec: z.coerce.number().int().min(0).max(36_000).optional().nullable(),
});

/** Pergunta em texto ou áudio para a Ester. Mesmo pipeline do dashboard web. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1AiAuth(request, "api/v1/clinical-chat");
  if (!auth.ok) return auth.response;

  const dbUser = auth.ctx.dbUser;
  if (!canUsePatientClinicalChat(dbUser.plan, auth.ctx.email, dbUser.isInfluencer)) {
    return apiV1Error("PLAN_REQUIRED", ESTER_PREMIUM_ERROR, 403);
  }

  const intra = await requireApiV1IntraUser(request, dbUser.id, dbUser.plan);
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let patientId = "";
    let typedText = "";
    let audio: { mimeType: string; base64: string } | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const parsedForm = FormSchema.safeParse({
        patientId:
          typeof formData.get("patientId") === "string" ? formData.get("patientId") : undefined,
        text: typeof formData.get("text") === "string" ? formData.get("text") : undefined,
        audioDurationSec:
          typeof formData.get("audioDurationSec") === "string"
            ? formData.get("audioDurationSec")
            : undefined,
      });
      if (!parsedForm.success) {
        return apiV1Error(
          "INVALID_INPUT",
          parsedForm.error.issues.map((i) => i.message).join("; "),
          400,
        );
      }

      patientId = parsedForm.data.patientId;
      typedText = parsedForm.data.text?.trim() ?? "";
      const audioFile = formData.get("audio");
      if (audioFile instanceof File && audioFile.size > 0) {
        if (audioFile.size > MAX_AUDIO_BYTES) {
          return apiV1Error("AUDIO_TOO_LARGE", "Arquivo de áudio excede o limite máximo permitido.", 400);
        }
        const resolvedMime = resolveAudioMime(audioFile);
        if (!ALLOWED_AUDIO_MIME.has(resolvedMime)) {
          return apiV1Error(
            "AUDIO_TYPE",
            `Tipo de áudio não permitido: ${audioFile.type || resolvedMime}`,
            400,
          );
        }
        const limits = getPlanLimits(dbUser.plan, auth.ctx.email, dbUser.isInfluencer);
        const audioDurationSec = parsedForm.data.audioDurationSec;
        const maxSec = limits.maxAudioMinutes * 60;
        if (
          audioDurationSec != null &&
          Number.isFinite(audioDurationSec) &&
          audioDurationSec > maxSec + 5
        ) {
          return apiV1Error(
            "AUDIO_DURATION",
            `Gravação excede o limite do seu plano (${formatAudioLimitPhrase(limits.maxAudioMinutes)} por envio).`,
            400,
          );
        }
        const buffer = Buffer.from(await audioFile.arrayBuffer());
        audio = { mimeType: resolvedMime, base64: buffer.toString("base64") };
      }
    } else {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
      }
      const parsed = JsonSchema.safeParse(body);
      if (!parsed.success) {
        return apiV1Error(
          "INVALID_INPUT",
          parsed.error.issues.map((i) => i.message).join("; "),
          400,
        );
      }
      patientId = parsed.data.patientId;
      typedText = parsed.data.text?.trim() ?? "";
    }

    if (!typedText && !audio) {
      return apiV1Error("EMPTY_MESSAGE", "Envie uma pergunta em texto ou áudio.", 400);
    }

    const runResult = await runClinicalChatRequest({
      userId: dbUser.id,
      patientId,
      userPlan: dbUser.plan,
      profession: dbUser.profession,
      userEmail: auth.ctx.email,
      isInfluencer: dbUser.isInfluencer,
      typedText,
      audio,
      activeIntraUser: intra.activeIntraUser,
    });

    if (!runResult.ok) {
      const status = runResult.error.includes("não encontrado") ? 404 : 502;
      return apiV1Error("CHAT_FAILED", runResult.error, status);
    }

    const evidenceQuota = await getClinicalChatEvidenceQuota(
      dbUser.id,
      auth.ctx.email,
      dbUser.isInfluencer,
      dbUser.plan,
    );

    return apiV1Ok({
      assistantMessage: runResult.assistantMessage,
      transcript: runResult.transcript,
      sessionId: runResult.sessionId,
      citations: runResult.citations,
      evidenceSearchUsed: runResult.evidenceSearchUsed,
      evidenceQuotaExceeded: runResult.evidenceQuotaExceeded ?? false,
      examAnalysisUsed: runResult.examAnalysisUsed ?? false,
      evidenceQuota,
    });
  } catch (e) {
    const msg = formatAiProviderErrorForUser(e);
    logger.warn("api/v1/clinical-chat exceção", {
      feature: "api/v1/clinical-chat",
      userId: dbUser.id,
      detail: e instanceof Error ? e.message : "unknown",
    });
    return apiV1Error("CHAT_FAILED", msg, 500);
  }
}
