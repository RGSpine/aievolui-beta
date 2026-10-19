import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { transcribePatientMedia } from "@/lib/b2c/patient-transcribe";
import { listHealthJournal } from "@/lib/b2c/health-journal";
import {
  ALLOWED_B2C_AUDIO_MIME,
  B2C_HEALTH_JOURNAL_RATE_LIMIT,
  MAX_HEALTH_JOURNAL_AUDIO_BYTES,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Relato falado do paciente. A transcrição literal vira o diário
 * (sozinha ou junto com o texto que ele já escreveu).
 */
export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Formulário inválido." }, { status: 400 });
  }

  const requestedProfileId =
    String(formData.get("healthProfileId") ?? "").trim() || null;
  const auth = await requireB2cPatientContext({
    healthProfileId: requestedProfileId,
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = await enforceRateLimit(
    `b2c-journal:${auth.ctx.authUserId}`,
    B2C_HEALTH_JOURNAL_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  const file = formData.get("audio");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Envie o áudio do relato." }, { status: 400 });
  }
  if (file.size > MAX_HEALTH_JOURNAL_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Áudio muito grande. Grave um relato mais curto." },
      { status: 400 },
    );
  }
  const mime = (file.type || "audio/webm").split(";")[0]!.trim().toLowerCase();
  if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
    return NextResponse.json(
      { error: "Formato de áudio não suportado." },
      { status: 400 },
    );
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
    return NextResponse.json(
      { error: "Não foi possível transcrever o áudio. Tente de novo." },
      { status: 422 },
    );
  }

  if (transcript.length < 4 && note.length < 4) {
    return NextResponse.json(
      { error: "Não consegui ouvir um relato. Fale de novo, um pouco mais perto." },
      { status: 422 },
    );
  }

  const spoken = transcript.slice(0, MAX_HEALTH_JOURNAL_CHARS);
  const hasNote = note.length >= 4;
  const hasSpoken = spoken.length >= 4;
  const body = hasNote && hasSpoken
    ? `${note}\n\n${spoken}`.slice(0, MAX_HEALTH_JOURNAL_CHARS)
    : hasSpoken
      ? spoken
      : note;
  const source = hasNote && hasSpoken ? "mixed" : hasSpoken ? "audio" : "text";

  await prisma.healthJournalEntry.create({
    data: {
      healthProfileId: auth.ctx.healthProfileId,
      body,
      source,
    },
  });

  revalidatePath("/mapa-saude");
  const entries = await listHealthJournal(auth.ctx.healthProfileId, 30);
  return NextResponse.json({ success: true, entries });
}
