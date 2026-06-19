import { z } from "zod";
import { reviseEvolutionContent } from "@/app/actions/ai";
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
import {
  kickEvolutionWorkerBestEffort,
  tryProcessQueuedEvolutionJobInline,
} from "@/lib/evolution-job-worker";
import {
  downloadDirectUpload,
  removeDirectUploadBestEffort,
} from "@/lib/uploads/direct-upload";

export const EvolutionFormSchema = z.object({
  mergeMode: z.boolean().default(false),
  revisionMode: z.boolean().default(false),
  existingContent: z.string().max(200_000).optional().nullable(),
  revisionContent: z.string().max(200_000).optional().nullable(),
  audioDurationSec: z.number().int().min(0).optional().nullable(),
  /** Path no bucket de uploads diretos (ver /api/v1/uploads/sign) — alternativa ao campo `audio`. */
  audioStoragePath: z.string().max(300).optional().nullable(),
});

export type EvolutionAuthUser = {
  id: string;
  email: string;
};

export type EvolutionProcessRevision = {
  kind: "revision";
  body: Record<string, unknown>;
};

export type EvolutionProcessSync = {
  kind: "sync";
  body: Record<string, unknown>;
};

export type EvolutionProcessAsync = {
  kind: "async";
  jobId: string;
  status: string;
  createdAt: Date;
};

export type EvolutionProcessError = {
  kind: "error";
  message: string;
  httpStatus: number;
};

export type EvolutionProcessResult =
  | EvolutionProcessRevision
  | EvolutionProcessSync
  | EvolutionProcessAsync
  | EvolutionProcessError;

function parseEvolutionFormData(formData: FormData) {
  return EvolutionFormSchema.safeParse({
    mergeMode: formData.get("mergeMode") === "true",
    revisionMode: formData.get("revisionMode") === "true",
    existingContent: formData.get("existingContent") as string | null,
    revisionContent: formData.get("revisionContent") as string | null,
    audioDurationSec:
      typeof formData.get("audioDurationSec") === "string"
        ? Number(formData.get("audioDurationSec"))
        : undefined,
    audioStoragePath:
      typeof formData.get("audioStoragePath") === "string"
        ? (formData.get("audioStoragePath") as string)
        : undefined,
  });
}

/**
 * Pipeline compartilhado de geração de evolução (web `/api/evolution` e `/api/v1/evolution`).
 * Requer auth já validada pelo caller.
 */
export async function processEvolutionFormData(
  authUser: EvolutionAuthUser,
  dbUserId: string | null,
  formData: FormData,
): Promise<EvolutionProcessResult> {
  const parsedForm = parseEvolutionFormData(formData);
  if (!parsedForm.success) {
    return {
      kind: "error",
      message: parsedForm.error.issues.map((i) => i.message).join("; "),
      httpStatus: 400,
    };
  }

  const {
    mergeMode,
    revisionMode,
    existingContent,
    revisionContent,
    audioDurationSec,
    audioStoragePath,
  } = parsedForm.data;

  if (revisionMode && revisionContent) {
    const result = await reviseEvolutionContent(revisionContent);
    if ("error" in result) {
      return { kind: "error", message: result.error, httpStatus: 500 };
    }
    return { kind: "revision", body: result as unknown as Record<string, unknown> };
  }

  const audioFile = formData.get("audio") as File | null;
  let audioBase64: string | null = null;
  let audioMimeForModel: string | null = null;
  let audioBytes: number | undefined;

  if (audioFile && audioFile.size > 0) {
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return {
        kind: "error",
        message: "Arquivo de áudio excede o limite de 40 MB.",
        httpStatus: 400,
      };
    }
    const resolvedMime = resolveAudioMime(audioFile);
    if (!ALLOWED_AUDIO_MIME.has(resolvedMime)) {
      return {
        kind: "error",
        message: `Tipo de áudio não permitido: ${audioFile.type || resolvedMime}`,
        httpStatus: 400,
      };
    }
    audioMimeForModel = resolvedMime;
    const audioArrayBuffer = await audioFile.arrayBuffer();
    audioBase64 = Buffer.from(audioArrayBuffer).toString("base64");
    audioBytes = audioFile.size;
  }

  // Upload direto (mobile/PWA): áudio já enviado ao Storage via signed URL.
  if (!audioBase64 && audioStoragePath) {
    if (!dbUserId) {
      return {
        kind: "error",
        message: "Conta sem registro local — upload direto indisponível.",
        httpStatus: 400,
      };
    }
    const download = await downloadDirectUpload(dbUserId, audioStoragePath, "audio");
    if (!download.ok) {
      return { kind: "error", message: download.error, httpStatus: download.httpStatus };
    }
    audioBase64 = download.buffer.toString("base64");
    audioMimeForModel = download.mime;
    audioBytes = download.buffer.byteLength;
    // Conteúdo já em memória — remover o objeto bruto do Storage (LGPD).
    void removeDirectUploadBestEffort(audioStoragePath);
  }

  const examFilesData = formData.getAll("examFiles") as File[];
  if (examFilesData.length > MAX_EXAM_FILES) {
    return {
      kind: "error",
      message: `Máximo de ${MAX_EXAM_FILES} arquivos de exame por requisição.`,
      httpStatus: 400,
    };
  }

  for (const f of examFilesData) {
    if (f.size > MAX_EXAM_BYTES) {
      return {
        kind: "error",
        message: `Arquivo "${f.name}" excede o limite de 4 MB.`,
        httpStatus: 400,
      };
    }
    const rawMime = (f.type || "").split(";")[0].trim().toLowerCase();
    const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    if (normalizedMime && !ALLOWED_EXAM_MIME.has(normalizedMime)) {
      return {
        kind: "error",
        message: `Tipo de arquivo não permitido: ${f.type || "desconhecido"}`,
        httpStatus: 400,
      };
    }
  }

  if (!audioBase64 && examFilesData.length === 0) {
    return {
      kind: "error",
      message: "Forneça um áudio ou pelo menos um arquivo de exame",
      httpStatus: 400,
    };
  }

  const processedExamFiles = await normalizeExamFiles(examFilesData);

  const shouldUseAsync =
    !revisionMode &&
    shouldUseAsyncAudioMode({
      hasAudio: !!audioBase64,
      audioDurationSec: audioDurationSec ?? null,
      audioBytes,
    });

  if (shouldUseAsync && dbUserId) {
    const job = await prisma.evolutionProcessingJob.create({
      data: {
        userId: dbUserId,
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
        logger.error("Evolution service: processamento inline (dev) do job falhou", {
          feature: "evolution-process",
          jobId: job.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    kickEvolutionWorkerBestEffort();

    if (!process.env.CRON_SECRET?.trim()) {
      logger.warn(
        "Evolution service: CRON_SECRET ausente — configure para processar jobs assíncronos.",
        { feature: "evolution-process" },
      );
    }

    return {
      kind: "async",
      jobId: job.id,
      status: job.status,
      createdAt: job.createdAt,
    };
  }

  if (shouldUseAsync && !dbUserId) {
    logger.warn("Evolution service: usuário sem registro local, fallback síncrono", {
      feature: "evolution-process",
      email: authUser.email.slice(0, 3) + "***",
    });
  }

  const result = await runEvolutionFromPayload(authUser, {
    mergeMode,
    existingContent: mergeMode && existingContent ? existingContent : undefined,
    audioBase64,
    audioMimeForModel,
    examFiles: processedExamFiles,
  });

  if ("error" in result) {
    return {
      kind: "error",
      message: result.error,
      httpStatus: result.error.includes("plano") ? 403 : 500,
    };
  }

  return { kind: "sync", body: result as unknown as Record<string, unknown> };
}
