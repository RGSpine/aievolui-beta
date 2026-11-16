import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { transcribePatientMedia } from "@/lib/b2c/patient-transcribe";
import { listHealthJournal } from "@/lib/b2c/health-journal";
import {
  ALLOWED_B2C_AUDIO_MIME,
  B2C_HEALTH_JOURNAL_RATE_LIMIT,
  MAX_HEALTH_JOURNAL_AUDIO_BYTES,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";

export const maxDuration = 120;

/**
 * Relato falado (audio) — versão Bearer da rota `/api/b2c/health-journal`.
 * A transcrição literal vira o diário, sozinha ou junto com o texto escrito.
 */
export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(
    B2C_HEALTH_JOURNAL_RATE_LIMIT,
    "api/v1/patient/journal-audio",
  );
  if (!auth.ok) return auth.response;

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
  const mime = (file.type || "audio/webm").split(";")[0]!.trim().toLowerCase();
  if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
    return apiV1Error("AUDIO_UNSUPPORTED", "Formato de áudio não suportado.", 400);
  }

  const note = sanitizeText(String(formData.get("note") ?? "")).slice(
    0,
    MAX_HEALTH_JOURNAL_CHARS,
  );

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

  if (transcript.length < 4 && note.length < 4) {
    return apiV1Error(
      "TRANSCRIPT_EMPTY",
      "Não consegui ouvir um relato. Fale de novo, um pouco mais perto.",
      422,
    );
  }

  const spoken = transcript.slice(0, MAX_HEALTH_JOURNAL_CHARS);
  const hasNote = note.length >= 4;
  const hasSpoken = spoken.length >= 4;
  const body =
    hasNote && hasSpoken
      ? `${note}\n\n${spoken}`.slice(0, MAX_HEALTH_JOURNAL_CHARS)
      : hasSpoken
        ? spoken
        : note;
  const source = hasNote && hasSpoken ? "mixed" : hasSpoken ? "audio" : "text";

  await prisma.healthJournalEntry.create({
    data: { healthProfileId: auth.ctx.healthProfileId, body, source },
  });

  revalidatePath("/mapa-saude");
  const entries = await listHealthJournal(auth.ctx.healthProfileId, 30);
  return apiV1Ok({ entries });
}
