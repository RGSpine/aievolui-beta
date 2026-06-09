import { prisma } from "@/lib/prisma";
import { RouteJobIdSchema } from "@/lib/api-schemas";

export type EvolutionJobStatusPayload =
  | {
      status: "SUCCEEDED";
      result: unknown;
      finishedAt: Date | null;
    }
  | {
      status: "FAILED";
      error: string;
      finishedAt: Date | null;
    }
  | {
      status: "QUEUED" | "PROCESSING";
      startedAt: Date | null;
      createdAt: Date;
    };

export type GetEvolutionJobResult =
  | { ok: true; payload: EvolutionJobStatusPayload }
  | { ok: false; reason: "invalid_id" | "not_found"; message: string };

/** Consulta job de evolução com isolamento por userId (LGPD). */
export async function getEvolutionJobForUser(
  jobId: string,
  userId: string,
): Promise<GetEvolutionJobResult> {
  const paramsParsed = RouteJobIdSchema.safeParse({ jobId });
  if (!paramsParsed.success) {
    return { ok: false, reason: "invalid_id", message: "ID de job inválido." };
  }

  const row = await prisma.evolutionProcessingJob.findFirst({
    where: { id: paramsParsed.data.jobId, userId },
    select: {
      status: true,
      resultData: true,
      errorMessage: true,
      finishedAt: true,
      startedAt: true,
      createdAt: true,
    },
  });

  if (!row) {
    return { ok: false, reason: "not_found", message: "Job não encontrado." };
  }

  if (row.status === "SUCCEEDED") {
    return {
      ok: true,
      payload: {
        status: row.status,
        result: row.resultData,
        finishedAt: row.finishedAt,
      },
    };
  }

  if (row.status === "FAILED") {
    return {
      ok: true,
      payload: {
        status: row.status,
        error: row.errorMessage || "Falha ao processar áudio.",
        finishedAt: row.finishedAt,
      },
    };
  }

  return {
    ok: true,
    payload: {
      status: row.status,
      startedAt: row.startedAt,
      createdAt: row.createdAt,
    },
  };
}
