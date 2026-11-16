import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

/**
 * Ledger de mensagens recebidas (idempotência).
 *
 * A Meta reentrega webhooks quando não recebe HTTP 200 em tempo. Gravar o
 * `messageId` antes de processar evita comando duplicado; guardar `replyText`
 * permite responder igual ao reenvio sem chamar LLM de novo.
 */

export type InboundLedgerState =
  | { state: "new"; id: string }
  | { state: "processing"; id: string }
  | { state: "done"; id: string; replyText: string | null; intent: string | null }
  | { state: "failed"; id: string; error: string | null };

export async function claimInboundMessage(params: {
  channel: string;
  messageId: string;
  fromHash: string;
}): Promise<InboundLedgerState> {
  try {
    const created = await prisma.channelInboundMessage.create({
      data: {
        channel: params.channel,
        messageId: params.messageId,
        fromHash: params.fromHash,
        status: "received",
      },
      select: { id: true },
    });
    return { state: "new", id: created.id };
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
      throw err;
    }
    const existing = await prisma.channelInboundMessage.findUnique({
      where: {
        channel_messageId: {
          channel: params.channel,
          messageId: params.messageId,
        },
      },
      select: { id: true, status: true, replyText: true, intent: true, error: true },
    });
    if (!existing) return { state: "processing", id: "" };
    if (existing.status === "processed") {
      return {
        state: "done",
        id: existing.id,
        replyText: existing.replyText,
        intent: existing.intent,
      };
    }
    if (existing.status === "failed") {
      return { state: "failed", id: existing.id, error: existing.error };
    }
    return { state: "processing", id: existing.id };
  }
}

export async function completeInboundMessage(params: {
  id: string;
  intent: string | null;
  replyText: string;
}): Promise<void> {
  if (!params.id) return;
  await prisma.channelInboundMessage.update({
    where: { id: params.id },
    data: {
      status: "processed",
      intent: params.intent,
      replyText: params.replyText.slice(0, 8000),
      error: null,
    },
  });
}

export async function failInboundMessage(params: {
  id: string;
  intent?: string | null;
  error: string;
}): Promise<void> {
  if (!params.id) return;
  await prisma.channelInboundMessage.update({
    where: { id: params.id },
    data: {
      status: "failed",
      intent: params.intent ?? null,
      error: params.error.slice(0, 500),
    },
  });
}
