import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireConsentFor, resolveProfileConsentOwner } from "@/lib/b2c/consent";
import { sanitizeText } from "@/lib/sanitize";
import { runPatientHealthChat } from "@/lib/b2c/health-chat";
import { processHealthIntake } from "@/lib/b2c/health-intake";
import { transcribePatientMedia } from "@/lib/b2c/patient-transcribe";
import { transcribeLongConsultation } from "@/lib/b2c/patient-transcribe-chunks";
import { scheduleJournalEmbedding } from "@/lib/b2c/journal-embedding";
import {
  ALLOWED_B2C_AUDIO_MIME,
  MAX_HEALTH_JOURNAL_AUDIO_BYTES,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";
import { registerCommandHandler } from "@/lib/commands/registry";
import { markPendingActionApplied } from "@/lib/commands/pending-action";
import {
  createB2cDraft,
  draftPreview,
} from "@/lib/commands/handlers/b2c-draft";
import type { CommandHandlerContext, CommandResult } from "@/lib/commands/types";

/**
 * Áudio de voz do WhatsApp: Opus em OGG, ~16 kbps ≈ 2 KB/s.
 * Usado só para estimar duração; `planAudioWindowsWithProbe` recalibra com o
 * tamanho real dos bytes.
 */
const BYTES_PER_SECOND_ESTIMATE = 2 * 1024;

/** ~2 min. Acima disso, transcrevemos em janelas para não truncar. */
const LONG_TRANSCRIBE_THRESHOLD_BYTES = 2 * 60 * BYTES_PER_SECOND_ESTIMATE;

const chatInputSchema = z.object({
  text: z.string().min(1).max(4000),
  healthProfileId: z.string().min(1).max(80),
});

async function handleHealthChat(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  const parsed = chatInputSchema.safeParse({
    text: ctx.envelope.text,
    healthProfileId: ctx.envelope.healthProfileId,
  });
  if (!parsed.success) {
    return {
      kind: "error",
      text: "Informe o texto e o healthProfileId.",
      status: 400,
    };
  }

  const result = await runPatientHealthChat({
    healthProfileId: parsed.data.healthProfileId,
    userText: parsed.data.text,
  });
  if (!result.success) {
    return { kind: "error", text: result.error, status: 422 };
  }
  return {
    kind: "reply",
    text: result.reply,
    data: {
      citations: result.citations,
      evidenceSearchUsed: result.evidenceSearchUsed,
    },
  };
}

async function handleHealthIntake(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  if (!ctx.envelope.healthProfileId) {
    return {
      kind: "error",
      text: "healthProfileId é obrigatório para intake.",
      status: 400,
    };
  }

  const media = ctx.envelope.media ?? [];
  const audioPart = media.find((m) => m.kind === "audio" && m.data);
  const imageParts = media.filter(
    (m) => (m.kind === "image" || m.kind === "pdf") && m.data,
  );

  if (!audioPart && imageParts.length === 0) {
    return {
      kind: "error",
      text: "Envie áudio da consulta ou imagem/PDF de exame.",
      status: 400,
    };
  }

  const sourceType = audioPart
    ? imageParts.length > 0
      ? "consultation_bundle"
      : "consultation_audio"
    : "exam_ocr";

  const result = await processHealthIntake({
    healthProfileId: ctx.envelope.healthProfileId,
    sourceType,
    audio: audioPart?.data
      ? { base64: audioPart.data, mimeType: audioPart.mimeType }
      : undefined,
    images: imageParts.map((part) => ({
      base64: part.data!,
      mimeType: part.mimeType,
    })),
  });

  if (!result.success) {
    return { kind: "error", text: result.error, status: 422 };
  }

  return {
    kind: "reply",
    text: result.translatedExplanation.slice(0, 1500),
    data: {
      summaryId: result.summaryId,
      sourceType,
    },
  };
}

/**
 * LGPD art. 11, I — defesa em profundidade para gravação de relato.
 * O consentimento é do titular do perfil, não de quem manda a mensagem.
 * `kind="ai"` quando houve áudio (transcrição), `manual` quando é só texto.
 */
async function requireJournalConsent(
  healthProfileId: string,
  kind: "manual" | "ai",
): Promise<CommandResult | null> {
  const ownerId = await resolveProfileConsentOwner(healthProfileId);
  if (!ownerId) return null; // perfil inválido: o fluxo principal já recusa
  const error = await requireConsentFor(ownerId, kind);
  if (!error) return null;
  return { kind: "error", text: error, status: 403 };
}

async function handleHealthJournal(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  if (!ctx.envelope.healthProfileId) {
    return {
      kind: "error",
      text: "healthProfileId é obrigatório para o relato.",
      status: 400,
    };
  }

  const note = sanitizeText(ctx.envelope.text ?? "").slice(
    0,
    MAX_HEALTH_JOURNAL_CHARS,
  );
  const audioPart = (ctx.envelope.media ?? []).find(
    (m) => m.kind === "audio" && m.data,
  );

  let transcript = "";
  if (audioPart?.data) {
    const approxBytes = Math.ceil((audioPart.data.length * 3) / 4);
    if (approxBytes > MAX_HEALTH_JOURNAL_AUDIO_BYTES) {
      return {
        kind: "error",
        text: "Áudio muito grande. Grave um relato mais curto.",
        status: 400,
      };
    }
    const mime = (audioPart.mimeType || "audio/webm")
      .split(";")[0]!
      .trim()
      .toLowerCase();
    // `||`, não `&&`: qualquer MIME fora da allowlist precisa ser recusado.
    // Com `&&` um "audio/qualquer-coisa" inventado passava adiante.
    if (!mime.startsWith("audio/") || !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
      return {
        kind: "error",
        text: "Formato de áudio não suportado.",
        status: 400,
      };
    }
    try {
      // Acima de ~2 min a passada única do Gemini trunca a transcrição e o
      // relato perde o final. Nesses casos usamos o pipeline em janelas,
      // o mesmo do intake de consulta.
      const longAudio = approxBytes > LONG_TRANSCRIBE_THRESHOLD_BYTES;
      transcript = sanitizeText(
        longAudio
          ? (
              await transcribeLongConsultation({
                buffer: Buffer.from(audioPart.data!, "base64"),
                mimeType: mime,
                durationSec:
                  approxBytes / BYTES_PER_SECOND_ESTIMATE > 0
                    ? Math.round(approxBytes / BYTES_PER_SECOND_ESTIMATE)
                    : null,
              })
            ).text
          : await transcribePatientMedia({
              audio: { mimeType: mime || "audio/webm", base64: audioPart.data },
              images: [],
            }),
      );
    } catch {
      return {
        kind: "error",
        text: "Não foi possível transcrever o áudio. Tente de novo.",
        status: 422,
      };
    }
  }

  const spoken = transcript.slice(0, MAX_HEALTH_JOURNAL_CHARS);
  const hasNote = note.length >= 4;
  const hasSpoken = spoken.length >= 4;
  if (!hasNote && !hasSpoken) {
    return {
      kind: "error",
      text: "Escreva ou grave um relato com pelo menos algumas palavras.",
      status: 422,
    };
  }

  const body =
    hasNote && hasSpoken
      ? `${note}\n\n—\n${spoken}`.slice(0, MAX_HEALTH_JOURNAL_CHARS)
      : hasSpoken
        ? spoken
        : note;
  const source = hasNote && hasSpoken ? "mixed" : hasSpoken ? "audio" : "text";

  if (ctx.envelope.applyMode === "draft") {
    return createB2cDraft({
      envelope: ctx.envelope,
      subjectKey: ctx.envelope.subjectKey,
      intent: "b2c.health_journal",
      kind: "journal_apply",
      payload: { body, source },
      summary: draftPreview(
        "Guardar este relato no mapa?",
        body,
      ),
    });
  }

  const consentBlock = await requireJournalConsent(
    ctx.envelope.healthProfileId,
    hasSpoken ? "ai" : "manual",
  );
  if (consentBlock) return consentBlock;

  const entry = await prisma.healthJournalEntry.create({
    data: {
      healthProfileId: ctx.envelope.healthProfileId,
      body,
      source,
    },
    select: { id: true, createdAt: true },
  });

  scheduleJournalEmbedding(entry.id);

  return {
    kind: "reply",
    text: "Relato salvo no Mapa de Saúde.",
    data: { entryId: entry.id, createdAt: entry.createdAt.toISOString() },
  };
}

export type B2cPendingPayload = {
  kind: "journal_apply" | "checkin_apply" | "care_item_apply" | "share_apply";
  healthProfileId: string | null;
  body?: string;
  source?: string;
  [key: string]: unknown;
};

/**
 * Aplica um PendingAction B2C já confirmado.
 * Não reextrai nada: usa o payload congelado no rascunho.
 */
export async function applyConfirmedB2cPending(params: {
  subjectKey: string;
  pendingId: string;
  payload: Record<string, unknown>;
}): Promise<CommandResult> {
  const payload = params.payload as B2cPendingPayload;
  const healthProfileId =
    typeof payload.healthProfileId === "string" ? payload.healthProfileId : null;
  if (!healthProfileId) {
    return {
      kind: "error",
      text: "Perfil de saúde ausente no rascunho.",
      status: 400,
    };
  }

  // Defesa em profundidade: o perfil precisa pertencer a quem confirma.
  const profile = await prisma.healthProfile.findFirst({
    where: {
      id: healthProfileId,
      OR: [
        { patient: { userId: params.subjectKey } },
        {
          members: {
            some: {
              memberPatientId: params.subjectKey,
              status: "ACTIVE",
            },
          },
        },
      ],
    },
    select: { id: true },
  });
  if (!profile) {
    return {
      kind: "error",
      text: "Você não tem acesso a esse perfil.",
      status: 403,
    };
  }

  if (payload.kind === "journal_apply") {
    const body = typeof payload.body === "string" ? payload.body : "";
    if (body.trim().length < 4) {
      return { kind: "error", text: "Relato vazio.", status: 422 };
    }
    const src = typeof payload.source === "string" ? payload.source : "text";
    const consentBlock = await requireJournalConsent(
      healthProfileId,
      src === "audio" || src === "mixed" ? "ai" : "manual",
    );
    if (consentBlock) return consentBlock;

    const entry = await prisma.healthJournalEntry.create({
      data: {
        healthProfileId,
        body,
        source: src,
      },
      select: { id: true },
    });
    scheduleJournalEmbedding(entry.id);
    await markPendingActionApplied({
      id: params.pendingId,
      result: { entryId: entry.id },
    });
    return {
      kind: "reply",
      text: "Relato salvo no Mapa de Saúde.",
      data: { entryId: entry.id },
    };
  }

  return {
    kind: "error",
    text: `Rascunho do tipo ${String(payload.kind)} ainda não é suportado por aqui.`,
    status: 400,
  };
}

export function registerB2cHandlers(): void {
  registerCommandHandler("b2c.health_chat", handleHealthChat);
  registerCommandHandler("b2c.health_intake", handleHealthIntake);
  registerCommandHandler("b2c.health_journal", handleHealthJournal);
}
