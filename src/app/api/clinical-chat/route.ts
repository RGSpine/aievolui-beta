import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  aiBillingRateLimitMessage,
  enforceAiBillingRateLimit,
} from "@/lib/ai-billing-rate-limit";
import { getRequestClientIp } from "@/lib/request-client-ip";
import {
  ALLOWED_AUDIO_MIME,
  MAX_AUDIO_BYTES,
  resolveAudioMime,
} from "@/lib/evolution-hybrid";
import {
  canUsePatientClinicalChat,
  formatAudioLimitPhrase,
  getPlanLimits,
} from "@/lib/plan-limits";
import { logger } from "@/lib/logger";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import { runClinicalChatRequest } from "@/lib/clinical-chat/run-clinical-chat";
import { getClinicalChatEvidenceQuota } from "@/lib/clinical-chat/evidence-quota";

export const maxDuration = 300;

const FormSchema = z.object({
  patientId: z.string().uuid(),
  text: z.string().max(4000).optional().nullable(),
  audioDurationSec: z.coerce.number().int().min(0).max(36_000).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return NextResponse.json(
        { success: false, error: "Não autenticado. Faça login para continuar." },
        { status: 401 },
      );
    }

    const rl = await enforceAiBillingRateLimit({
      userKey: authUser.email.toLowerCase(),
      ip: getRequestClientIp(request.headers),
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: aiBillingRateLimitMessage(rl.resetIn) },
        { status: 429 },
      );
    }

    const dbUser = await prisma.user.findFirst({
      where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
      select: { id: true, plan: true, email: true, isInfluencer: true, profession: true },
    });
    if (!dbUser?.id) {
      return NextResponse.json(
        { success: false, error: "Usuário não encontrado na base da aplicação." },
        { status: 400 },
      );
    }
    if (!canUsePatientClinicalChat(dbUser.plan, dbUser.email, dbUser.isInfluencer)) {
      return NextResponse.json(
        {
          success: false,
          error: "O chat clínico está disponível no plano PREMIUM. Faça upgrade para continuar.",
        },
        { status: 403 },
      );
    }

    const limits = getPlanLimits(dbUser.plan, dbUser.email, dbUser.isInfluencer);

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
      return NextResponse.json(
        { success: false, error: parsedForm.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const { patientId, text, audioDurationSec } = parsedForm.data;
    const typedText = text?.trim() ?? "";

    const audioFile = formData.get("audio") as File | null;
    let audio: { mimeType: string; base64: string } | null = null;
    if (audioFile && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { success: false, error: "Arquivo de áudio excede o limite máximo permitido." },
          { status: 400 },
        );
      }
      const resolvedMime = resolveAudioMime(audioFile);
      if (!ALLOWED_AUDIO_MIME.has(resolvedMime)) {
        return NextResponse.json(
          {
            success: false,
            error: `Tipo de áudio não permitido: ${audioFile.type || resolvedMime}`,
          },
          { status: 400 },
        );
      }
      const maxSec = limits.maxAudioMinutes * 60;
      if (
        audioDurationSec != null &&
        Number.isFinite(audioDurationSec) &&
        audioDurationSec > maxSec + 5
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Gravação excede o limite do seu plano (${formatAudioLimitPhrase(limits.maxAudioMinutes)} por envio).`,
          },
          { status: 400 },
        );
      }
      const buffer = Buffer.from(await audioFile.arrayBuffer());
      audio = { mimeType: resolvedMime, base64: buffer.toString("base64") };
    }

    if (!typedText && !audio) {
      return NextResponse.json(
        { success: false, error: "Envie uma pergunta em texto ou áudio." },
        { status: 400 },
      );
    }

    const runResult = await runClinicalChatRequest({
      userId: dbUser.id,
      patientId,
      userPlan: dbUser.plan,
      profession: dbUser.profession,
      userEmail: dbUser.email,
      isInfluencer: dbUser.isInfluencer,
      typedText,
      audio,
    });

    if (!runResult.ok) {
      const status = runResult.error.includes("não encontrado") ? 404 : 502;
      return NextResponse.json({ success: false, error: runResult.error }, { status });
    }

    const evidenceQuota = await getClinicalChatEvidenceQuota(
      dbUser.id,
      dbUser.email,
      dbUser.isInfluencer,
      dbUser.plan,
    );

    return NextResponse.json({
      success: true,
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
    logger.warn("clinical-chat exceção", {
      detail: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
