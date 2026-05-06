import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { reviseEvolutionContent } from "@/app/actions/ai";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { checkRateLimit, AI_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_AUDIO_MIME,
  ALLOWED_EXAM_MIME,
  MAX_AUDIO_BYTES,
  MAX_EXAM_BYTES,
  MAX_EXAM_FILES,
  normalizeExamFiles,
  resolveAudioMime,
  runEvolutionFromPayload,
  shouldUseAsyncAudioMode,
} from "@/lib/evolution-hybrid";
import { EVOLUTION_CRON_MAX_DURATION } from "@/lib/evolution-cron-limits";
import {
  kickEvolutionWorkerBestEffort,
  tryProcessQueuedEvolutionJobInline,
} from "@/lib/evolution-job-worker";

/**
 * Mesmo teto que o worker (`EVOLUTION_CRON_MAX_DURATION_SECONDS`): caminho síncrono ou payloads grandes.
 * Em Hobby pode ser preciso baixar a env para 300.
 */
export const maxDuration = EVOLUTION_CRON_MAX_DURATION;

const EvolutionFormSchema = z.object({
  mergeMode: z.boolean().default(false),
  revisionMode: z.boolean().default(false),
  existingContent: z.string().max(200_000).optional().nullable(),
  revisionContent: z.string().max(200_000).optional().nullable(),
  audioDurationSec: z.number().int().min(0).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    // ========== AUTENTICAÇÃO OBRIGATÓRIA ==========
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      logger.warn("API evolution: acesso não autenticado bloqueado", { feature: "api/evolution" });
      return NextResponse.json(
        { error: "Não autenticado. Faça login para continuar." },
        { status: 401 }
      );
    }

    // ========== RATE LIMITING ==========
    const rateLimitResult = checkRateLimit(
      `evolution:${authUser.email}`,
      AI_GENERATION_RATE_LIMIT
    );
    if (!rateLimitResult.allowed) {
      logger.warn("API evolution: rate limit excedido", {
        feature: "api/evolution",
        email: authUser.email.slice(0, 3) + "***",
      });
      return NextResponse.json(
        { error: `Muitas requisições. Tente novamente em ${rateLimitResult.resetIn}s.` },
        { status: 429 }
      );
    }
    // ===============================================

    // Receber e validar FormData
    const formData = await request.formData();

    const parsedForm = EvolutionFormSchema.safeParse({
      mergeMode: formData.get('mergeMode') === 'true',
      revisionMode: formData.get('revisionMode') === 'true',
      existingContent: formData.get('existingContent') as string | null,
      revisionContent: formData.get('revisionContent') as string | null,
      audioDurationSec:
        typeof formData.get("audioDurationSec") === "string"
          ? Number(formData.get("audioDurationSec"))
          : undefined,
    });
    if (!parsedForm.success) {
      return NextResponse.json(
        { error: parsedForm.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }
    const { mergeMode, revisionMode, existingContent, revisionContent, audioDurationSec } = parsedForm.data;

    // Modo de revisão: apenas organiza o texto existente
    if (revisionMode && revisionContent) {
      console.log(`📝 [DEBUG] Modo REVISÃO - organizando texto existente`);
      const result = await reviseEvolutionContent(revisionContent);
      
      if ('error' in result) {
        return NextResponse.json({ error: result.error }, { status: 500 });
      }
      
      return NextResponse.json(result);
    }
    
    // Recuperar e validar áudio (opcional)
    const audioFile = formData.get('audio') as File | null;
    let audioBase64: string | null = null;
    let audioMimeForModel: string | null = null;

    if (audioFile && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json({ error: "Arquivo de áudio excede o limite de 40 MB." }, { status: 400 });
      }
      const resolvedMime = resolveAudioMime(audioFile);
      if (!ALLOWED_AUDIO_MIME.has(resolvedMime)) {
        return NextResponse.json(
          { error: `Tipo de áudio não permitido: ${audioFile.type || resolvedMime}` },
          { status: 400 },
        );
      }
      audioMimeForModel = resolvedMime;
      const audioArrayBuffer = await audioFile.arrayBuffer();
      const audioBuffer = Buffer.from(audioArrayBuffer);
      audioBase64 = audioBuffer.toString('base64');
    }

    // Recuperar e validar arquivos de exame
    const examFilesData = formData.getAll('examFiles') as File[];
    if (examFilesData.length > MAX_EXAM_FILES) {
      return NextResponse.json(
        { error: `Máximo de ${MAX_EXAM_FILES} arquivos de exame por requisição.` },
        { status: 400 }
      );
    }
    for (const f of examFilesData) {
      if (f.size > MAX_EXAM_BYTES) {
        return NextResponse.json({ error: `Arquivo "${f.name}" excede o limite de 4 MB.` }, { status: 400 });
      }
      const rawMime = (f.type || "").split(";")[0].trim().toLowerCase();
      const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      if (normalizedMime && !ALLOWED_EXAM_MIME.has(normalizedMime)) {
        return NextResponse.json({ error: `Tipo de arquivo não permitido: ${f.type || "desconhecido"}` }, { status: 400 });
      }
    }
    console.log(`📥 [DEBUG] Recebidos ${examFilesData.length} arquivo(s) de exame via FormData`);
    
    // Validar: precisa ter áudio OU exames (pelo menos um)
    if (!audioBase64 && examFilesData.length === 0) {
      return NextResponse.json(
        { error: "Forneça um áudio ou pelo menos um arquivo de exame" },
        { status: 400 }
      );
    }
    
    const processedExamFiles = await normalizeExamFiles(examFilesData);
    
    console.log(`📤 [DEBUG] Enviando ${processedExamFiles.length} arquivo(s) processado(s) para generateEvolution`);

    const shouldUseAsync =
      !revisionMode &&
      shouldUseAsyncAudioMode({
        hasAudio: !!audioBase64,
        audioDurationSec: audioDurationSec ?? null,
        audioBytes: audioFile?.size,
      });

    if (shouldUseAsync) {
      const dbUser = await prisma.user.findFirst({
        where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
        select: { id: true },
      });
      if (dbUser?.id) {
        const job = await prisma.evolutionProcessingJob.create({
          data: {
            userId: dbUser.id,
            status: "QUEUED",
            requestData: {
              mergeMode,
              existingContent: mergeMode && existingContent ? existingContent : undefined,
              audioBase64,
              audioMimeForModel,
              examFiles: processedExamFiles,
            },
          },
          select: { id: true, status: true, createdAt: true },
        });
        if (process.env.NODE_ENV === "development") {
          void tryProcessQueuedEvolutionJobInline(job.id).catch((err: unknown) => {
            logger.error("API evolution: processamento inline (dev) do job falhou", {
              feature: "api/evolution",
              jobId: job.id,
              error: err instanceof Error ? err.message : String(err),
            });
          });
        }
        kickEvolutionWorkerBestEffort();
        if (!process.env.CRON_SECRET?.trim()) {
          logger.warn(
            "API evolution: CRON_SECRET ausente — configure para processar jobs assíncronos (cron ou kick).",
            { feature: "api/evolution" },
          );
        }
        return NextResponse.json(
          { async: true, jobId: job.id, status: job.status, createdAt: job.createdAt },
          { status: 202 },
        );
      }
      logger.warn("API evolution: usuário sem registro local, fallback síncrono", {
        feature: "api/evolution",
        email: authUser.email.slice(0, 3) + "***",
      });
    }

    const result = await runEvolutionFromPayload(
      { id: authUser.id, email: authUser.email },
      {
        mergeMode,
        existingContent: mergeMode && existingContent ? existingContent : undefined,
      audioBase64,
      audioMimeForModel,
        examFiles: processedExamFiles,
      },
    );
    
    // Verificar se houve erro
    if ('error' in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.error.includes("plano") ? 403 : 500 }
      );
    }
    
    // Retornar resultado
    return NextResponse.json(result);
  } catch (error) {
    console.error("❌ [ERRO] na rota /api/evolution:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Erro desconhecido ao processar evolução",
      },
      { status: 500 }
    );
  }
}
