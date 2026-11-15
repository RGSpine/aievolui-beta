import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { runPatientHealthChat } from "@/lib/b2c/health-chat";
import { processHealthIntake } from "@/lib/b2c/health-intake";
import { transcribePatientMedia } from "@/lib/b2c/patient-transcribe";
import {
  ALLOWED_B2C_AUDIO_MIME,
  MAX_HEALTH_JOURNAL_AUDIO_BYTES,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";
import { registerCommandHandler } from "@/lib/commands/registry";
import type { CommandHandlerContext, CommandResult } from "@/lib/commands/types";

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
      sourceType: result.sourceType,
    },
  };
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
    if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
      return {
        kind: "error",
        text: "Formato de áudio não suportado.",
        status: 400,
      };
    }
    try {
      transcript = sanitizeText(
        await transcribePatientMedia({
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

  const entry = await prisma.healthJournalEntry.create({
    data: {
      healthProfileId: ctx.envelope.healthProfileId,
      body,
      source,
    },
    select: { id: true, createdAt: true },
  });

  return {
    kind: "reply",
    text: "Relato salvo no Mapa de Saúde.",
    data: { entryId: entry.id, createdAt: entry.createdAt.toISOString() },
  };
}

export function registerB2cHandlers(): void {
  registerCommandHandler("b2c.health_chat", handleHealthChat);
  registerCommandHandler("b2c.health_intake", handleHealthIntake);
  registerCommandHandler("b2c.health_journal", handleHealthJournal);
}
