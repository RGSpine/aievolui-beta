import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { requireConsentFor } from "@/lib/b2c/consent";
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
import {
  assessJournalEntry,
  shouldAlertProfessional,
  shouldNotifyPatient,
  toJournalTriage,
} from "@/lib/clinical-chat/assess-journal-entry";
import { dispatchJournalAlert } from "@/lib/clinical-chat/journal-alert";
import { logger } from "@/lib/logger";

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
    scope: "LOG_JOURNAL",
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // LGPD art. 11, I — checagem ANTES de chamar o modelo: sem consentimento,
  // o áudio nem é transcrito.
  const consentError = await requireConsentFor(auth.ctx.patientId, "ai");
  if (consentError) {
    return NextResponse.json(
      { error: consentError, code: "CONSENT_REQUIRED" },
      { status: 403 },
    );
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
  // Teto de duração do relato (10 min) — a UI já limita o gravador; aqui é
  // defesa de servidor quando o cliente informa a duração.
  const durationRaw = Number(String(formData.get("durationSec") ?? "").trim());
  if (Number.isFinite(durationRaw) && durationRaw > MAX_HEALTH_JOURNAL_AUDIO_SECONDS) {
    return NextResponse.json(
      {
        error: `O relato em áudio pode ter até ${MAX_HEALTH_JOURNAL_AUDIO_SECONDS / 60} minutos.`,
      },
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
    return NextResponse.json(
      { error: "Não foi possível transcrever o áudio. Tente de novo." },
      { status: 422 },
    );
  }

  if (transcript.length < 4 && note.length < 4 && !domains?.domains) {
    return NextResponse.json(
      { error: "Não consegui ouvir um relato. Fale de novo, um pouco mais perto." },
      { status: 422 },
    );
  }

  const composed = composeJournalBody({ text: note, transcript, domains });
  if (composed.body.trim().length < 4) {
    return NextResponse.json(
      { error: "Não consegui ouvir um relato. Fale de novo, um pouco mais perto." },
      { status: 422 },
    );
  }
  const body = composed.body.slice(0, MAX_HEALTH_JOURNAL_CHARS + 600);

  const created = await prisma.healthJournalEntry.create({
    data: {
      healthProfileId: auth.ctx.healthProfileId,
      body,
      ...(domains?.domains ? { domains } : {}),
      source: composed.source,
    },
    select: { id: true },
  });

  // —— Triagem clínica (red flag + comparativo com o top tier) ——
  // NUNCA bloqueia o salvamento: o paciente já registrou o que sente, e isso é
  // dado que o profissional precisa ver mesmo que a avaliação falhe. Falha aqui
  // vira "sem triagem" (triage NULL), não erro para o paciente.
  let triage: Awaited<ReturnType<typeof toJournalTriage>> | null = null;
  let notifyPatient = false;
  try {
    const result = await assessJournalEntry({
      entryId: created.id,
      healthProfileId: auth.ctx.healthProfileId,
    });
    if (result) {
      triage = toJournalTriage(result, new Date());
      notifyPatient = shouldNotifyPatient(triage);
      await prisma.healthJournalEntry.update({
        where: { id: created.id },
        data: { triage },
      });
      // Alerta ao profissional vinculado: só HIGH/CRITICAL. A falha é silenciosa
      // para o paciente — a triagem fica persistida e o relato aparece na ficha
      // de qualquer forma.
      if (shouldAlertProfessional(triage)) {
        const profile = await prisma.healthProfile.findUnique({
          where: { id: auth.ctx.healthProfileId },
          select: { relationship: true, dateOfBirth: true },
        });
        await dispatchJournalAlert({
          healthProfileId: auth.ctx.healthProfileId,
          entryId: created.id,
          triage,
          reportedAt: new Date(),
          // Perfil do próprio paciente não exige consentimento de responsável;
          // perfil de menor só alerta se o responsável já autorizou o
          // compartilhamento com profissional (LGPD art. 14). `relationship:
          // "self"` ou ausente = titular.
          guardianConsentGiven:
            !profile ||
            profile.relationship === null ||
            profile.relationship === "self",
        });
      }
    }
  } catch (error) {
    logger.warn("Triagem do relato falhou (relato preservado)", {
      feature: "b2c-health-journal",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  scheduleJournalEmbedding(created.id);

  revalidatePath("/mapa-saude");
  const entries = await listHealthJournal(auth.ctx.healthProfileId, 30);
  return NextResponse.json({
    success: true,
    entries,
    // A UI mostra o aviso de urgência só quando a triagem manda. `null` ou
    // `notifyPatient: false` = nada a interromper.
    triage:
      triage && notifyPatient
        ? {
            severity: triage.severity,
            escalateToEmergency: triage.escalateToEmergency,
            offerPrioritySlot: triage.offerPrioritySlot,
            blockExerciseAdvice: triage.blockExerciseAdvice,
          }
        : null,
  });
}
