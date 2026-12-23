import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requireConsentFor } from "@/lib/b2c/consent";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { transcribePatientMedia } from "@/lib/b2c/patient-transcribe";
import { listHealthJournal } from "@/lib/b2c/health-journal";
import {
  ALLOWED_B2C_AUDIO_MIME,
  B2C_HEALTH_JOURNAL_RATE_LIMIT,
  journalDomainPayloadSchema,
  MAX_HEALTH_JOURNAL_AUDIO_BYTES,
  MAX_HEALTH_JOURNAL_AUDIO_SECONDS,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";
import { composeJournalBody } from "@/lib/b2c/journal-structured";
import { scheduleJournalEmbedding } from "@/lib/b2c/journal-embedding";

export const maxDuration = 120;

/**
 * Relato falado (audio) — versão Bearer da rota `/api/b2c/health-journal`.
 * A transcrição literal vira o diário, sozinha ou junto com o texto escrito.
 */
export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(
    B2C_HEALTH_JOURNAL_RATE_LIMIT,
    "api/v1/patient/journal-audio",
    { scope: "LOG_JOURNAL" },
  );
  if (!auth.ok) return auth.response;

  // LGPD art. 11, I — sem consentimento para IA, não transcreve.
  const consentError = await requireConsentFor(auth.ctx.patientId, "ai");
  if (consentError) {
    return apiV1Error("CONSENT_REQUIRED", consentError, 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiV1Error("INVALID_FORM", "Formulário inválido.", 400);
  }

  const file = formData.get("audio");
  if (!(file instanceof File) || file.size === 0) {
    return apiV1Error("AUDIO_REQUIRED", "Envie o áudio do relato.", 400);
  }
  if (file.size > MAX_HEALTH_JOURNAL_AUDIO_BYTES) {
    return apiV1Error("AUDIO_TOO_LARGE", "Áudio muito grande. Grave um relato mais curto.", 400);
  }
  const durationRaw = Number(String(formData.get("durationSec") ?? "").trim());
  if (Number.isFinite(durationRaw) && durationRaw > MAX_HEALTH_JOURNAL_AUDIO_SECONDS) {
    return apiV1Error(
      "AUDIO_TOO_LONG",
      `O relato em áudio pode ter até ${MAX_HEALTH_JOURNAL_AUDIO_SECONDS / 60} minutos.`,
      400,
    );
  }
  const mime = (file.type || "audio/webm").split(";")[0]!.trim().toLowerCase();
  if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
    return apiV1Error("AUDIO_UNSUPPORTED", "Formato de áudio não suportado.", 400);
  }

  const note = sanitizeText(String(formData.get("note") ?? "")).slice(
    0,
    MAX_HEALTH_JOURNAL_CHARS,
  );

  const domainsRaw = formData.get("domains");
  const domainsParsed = journalDomainPayloadSchema.safeParse(
    typeof domainsRaw === "string" && domainsRaw.trim()
      ? (() => {
          try {
            return JSON.parse(domainsRaw);
          } catch {
            return undefined;
          }
        })()
      : undefined,
  );
  const domains = domainsParsed.success ? domainsParsed.data : undefined;

  let transcript = "";
  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    transcript = sanitizeText(
      await transcribePatientMedia({
        audio: { mimeType: mime || "audio/webm", base64 },
        images: [],
      }),
    );
  } catch {
    return apiV1Error("TRANSCRIBE_FAILED", "Não foi possível transcrever o áudio. Tente de novo.", 422);
  }

  if (transcript.length < 4 && note.length < 4 && !domains?.domains) {
    return apiV1Error(
      "TRANSCRIPT_EMPTY",
      "Não consegui ouvir um relato. Fale de novo, um pouco mais perto.",
      422,
    );
  }

  const composed = composeJournalBody({ text: note, transcript, domains });
  if (composed.body.trim().length < 4) {
    return apiV1Error(
      "TRANSCRIPT_EMPTY",
      "Não consegui ouvir um relato. Fale de novo, um pouco mais perto.",
      422,
    );
  }

  const created = await prisma.healthJournalEntry.create({
    data: {
      healthProfileId: auth.ctx.healthProfileId,
      body: composed.body.slice(0, MAX_HEALTH_JOURNAL_CHARS + 600),
      ...(domains?.domains ? { domains } : {}),
      source: composed.source,
    },
    select: { id: true },
  });

  scheduleJournalEmbedding(created.id);

  revalidatePath("/mapa-saude");
  const entries = await listHealthJournal(auth.ctx.healthProfileId, 30);
  return apiV1Ok({ entries });
}
