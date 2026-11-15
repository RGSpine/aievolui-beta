import { randomBytes } from "node:crypto";
import { PendingActionStatus, type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import type {
  CommandChannel,
  CommandIntent,
  CommandSubjectKind,
} from "@/lib/commands/types";
import {
  pendingActionSignaturesMatch,
  signPendingActionPayload,
} from "@/lib/commands/pending-action-sign";

const DEFAULT_TTL_MS = 10 * 60 * 1000;

export const createPendingActionInputSchema = z.object({
  subjectKey: z.string().min(1).max(120),
  subjectKind: z.enum(["professional", "patient"]),
  intent: z.string().min(1).max(80),
  channel: z.enum(["app", "whatsapp", "telegram"]),
  payload: z.record(z.string(), z.unknown()),
  ttlMs: z.number().int().min(30_000).max(60 * 60 * 1000).optional(),
});

export type CreatePendingActionInput = z.infer<
  typeof createPendingActionInputSchema
>;

export type PendingActionView = {
  id: string;
  nonce: string;
  intent: string;
  channel: CommandChannel;
  expiresAt: string;
  status: PendingActionStatus;
};

export async function createPendingAction(
  raw: CreatePendingActionInput,
): Promise<PendingActionView> {
  const input = createPendingActionInputSchema.parse(raw);
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + (input.ttlMs ?? DEFAULT_TTL_MS));
  const expiresAtIso = expiresAt.toISOString();
  const signature = signPendingActionPayload({
    nonce,
    subjectKey: input.subjectKey,
    intent: input.intent,
    expiresAtIso,
  });

  const row = await prisma.pendingAction.create({
    data: {
      nonce,
      subjectKey: input.subjectKey,
      subjectKind: input.subjectKind,
      intent: sanitizeText(input.intent).slice(0, 80),
      channel: input.channel,
      payload: input.payload as Prisma.InputJsonValue,
      signature,
      status: PendingActionStatus.PENDING,
      expiresAt,
    },
  });

  return {
    id: row.id,
    nonce: row.nonce,
    intent: row.intent,
    channel: row.channel as CommandChannel,
    expiresAt: row.expiresAt.toISOString(),
    status: row.status,
  };
}

export type ResolvePendingActionResult =
  | {
      ok: true;
      action: {
        id: string;
        nonce: string;
        subjectKey: string;
        subjectKind: CommandSubjectKind;
        intent: CommandIntent | string;
        channel: CommandChannel;
        payload: Record<string, unknown>;
      };
    }
  | { ok: false; error: string; status: number };

/**
 * Valida nonce + assinatura + TTL + sujeito. Marca CONFIRMED (ainda não APPLIED).
 */
export async function confirmPendingAction(params: {
  nonce: string;
  subjectKey: string;
}): Promise<ResolvePendingActionResult> {
  const nonce = params.nonce.trim();
  if (!nonce) {
    return { ok: false, error: "Nonce inválido.", status: 400 };
  }

  const row = await prisma.pendingAction.findUnique({ where: { nonce } });
  if (!row) {
    return { ok: false, error: "Ação não encontrada.", status: 404 };
  }
  if (row.subjectKey !== params.subjectKey) {
    return { ok: false, error: "Ação não autorizada.", status: 403 };
  }
  if (row.status !== PendingActionStatus.PENDING) {
    return {
      ok: false,
      error: `Ação já ${row.status.toLowerCase()}.`,
      status: 409,
    };
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.pendingAction.update({
      where: { id: row.id },
      data: { status: PendingActionStatus.EXPIRED },
    });
    return { ok: false, error: "Ação expirada.", status: 410 };
  }

  const expected = signPendingActionPayload({
    nonce: row.nonce,
    subjectKey: row.subjectKey,
    intent: row.intent,
    expiresAtIso: row.expiresAt.toISOString(),
  });
  if (!pendingActionSignaturesMatch(expected, row.signature)) {
    return { ok: false, error: "Assinatura inválida.", status: 403 };
  }

  await prisma.pendingAction.update({
    where: { id: row.id },
    data: {
      status: PendingActionStatus.CONFIRMED,
      confirmedAt: new Date(),
    },
  });

  const payload =
    row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
      ? (row.payload as Record<string, unknown>)
      : {};

  return {
    ok: true,
    action: {
      id: row.id,
      nonce: row.nonce,
      subjectKey: row.subjectKey,
      subjectKind: row.subjectKind as CommandSubjectKind,
      intent: row.intent,
      channel: row.channel as CommandChannel,
      payload,
    },
  };
}

export async function discardPendingAction(params: {
  nonce: string;
  subjectKey: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const row = await prisma.pendingAction.findUnique({
    where: { nonce: params.nonce.trim() },
  });
  if (!row) return { ok: false, error: "Ação não encontrada.", status: 404 };
  if (row.subjectKey !== params.subjectKey) {
    return { ok: false, error: "Ação não autorizada.", status: 403 };
  }
  if (row.status !== PendingActionStatus.PENDING) {
    return {
      ok: false,
      error: `Ação já ${row.status.toLowerCase()}.`,
      status: 409,
    };
  }
  await prisma.pendingAction.update({
    where: { id: row.id },
    data: {
      status: PendingActionStatus.DISCARDED,
      discardedAt: new Date(),
    },
  });
  return { ok: true };
}

export async function markPendingActionApplied(params: {
  id: string;
  result?: Record<string, unknown>;
}): Promise<void> {
  await prisma.pendingAction.update({
    where: { id: params.id },
    data: {
      status: PendingActionStatus.APPLIED,
      result: (params.result ?? null) as Prisma.InputJsonValue | undefined,
    },
  });
}

/** Assinatura pura para testes unitários (sem DB). */
export function signPendingActionForTests(parts: {
  nonce: string;
  subjectKey: string;
  intent: string;
  expiresAtIso: string;
}): string {
  return signPendingActionPayload(parts);
}

export function verifyPendingActionSignatureForTests(parts: {
  nonce: string;
  subjectKey: string;
  intent: string;
  expiresAtIso: string;
  signature: string;
}): boolean {
  const expected = signPendingActionPayload(parts);
  return pendingActionSignaturesMatch(expected, parts.signature);
}
