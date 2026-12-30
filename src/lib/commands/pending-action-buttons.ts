import {
  confirmPendingAction,
  discardPendingAction,
  markPendingActionApplied,
} from "@/lib/commands/pending-action";
import type { ResolvePendingActionResult } from "@/lib/commands/pending-action";
import { confirmAndApplyB2bPending } from "@/lib/commands/handlers/b2b";
import { applyConfirmedB2cPending } from "@/lib/commands/handlers/b2c";
import { PendingActionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CommandResult } from "@/lib/commands/types";

/**
 * Roteamento dos botões Confirmar / Ajustar / Descartar (Onda 2, PR 2)
 * — e o confirm genérico usado pela UI do app (PR 3).
 *
 * O WhatsApp devolve o clique como `replyId` (`confirm:<nonce>`). Este módulo
 * traduz o clique na ação correspondente do Command Bus — o mesmo caminho que
 * o app usaria. Nada de lógica nova por canal.
 */

export const PENDING_ACTION_BUTTON_ACTIONS = [
  "confirm",
  "adjust",
  "discard",
] as const;

export type PendingActionButtonAction =
  (typeof PENDING_ACTION_BUTTON_ACTIONS)[number];

export type ParsedButtonReply = {
  action: PendingActionButtonAction;
  nonce: string;
};

/** `confirm:abc123` → `{ action: "confirm", nonce: "abc123" }`. */
export function parsePendingActionReplyId(
  replyId: string | null | undefined,
): ParsedButtonReply | null {
  if (!replyId) return null;
  const idx = replyId.indexOf(":");
  if (idx <= 0) return null;
  const action = replyId.slice(0, idx).toLowerCase();
  const nonce = replyId.slice(idx + 1).trim();
  if (!nonce || nonce.length > 120) return null;
  if (!PENDING_ACTION_BUTTON_ACTIONS.includes(action as PendingActionButtonAction)) {
    return null;
  }
  return { action: action as PendingActionButtonAction, nonce };
}

/** Botões enviados junto do rascunho (formato Meta interactive buttons). */
export function buildPendingActionButtons(nonce: string) {
  return [
    { id: `confirm:${nonce}`, title: "Confirmar" },
    { id: `adjust:${nonce}`, title: "Ajustar" },
    { id: `discard:${nonce}`, title: "Descartar" },
  ];
}

export type ApplyPendingOutcome =
  | { ok: true; result: CommandResult }
  | { ok: false; error: string; status: number };

function isProfessional(subjectKind: string): boolean {
  return subjectKind === "professional";
}

/**
 * Aplica a ação que já está CONFIRMED, escolhendo B2B ou B2C pelo `subjectKind`
 * e marcando APPLIED no fim.
 *
 * Exportado para o fluxo do app (`/api/commands/confirm`), que confirma pela
 * UI em vez de por botão do WhatsApp.
 */
export async function applyConfirmedPending(params: {
  confirmed: Extract<ResolvePendingActionResult, { ok: true }>["action"];
}): Promise<ApplyPendingOutcome> {
  const { confirmed } = params;
  try {
    const result = isProfessional(confirmed.subjectKind)
      ? await confirmAndApplyB2bPending(confirmed)
      : await applyConfirmedB2cPending({
          subjectKey: confirmed.subjectKey,
          pendingId: confirmed.id,
          payload: confirmed.payload,
        });

    // Handlers de erro não gravaram APPLIED; marcamos só o sucesso.
    if (result.kind !== "error") {
      const row = await prisma.pendingAction.findUnique({
        where: { id: confirmed.id },
        select: { status: true },
      });
      if (row?.status === PendingActionStatus.CONFIRMED) {
        await markPendingActionApplied({ id: confirmed.id });
      }
    }
    return { ok: true, result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Falha ao aplicar a ação.",
      status: 500,
    };
  }
}

/** Confirmar → aplica. Descartar → marca DISCARDED. Ajustar → pede o novo texto. */
export async function handlePendingActionReply(params: {
  replyId: string;
  subjectKey: string;
}): Promise<CommandResult> {
  const parsed = parsePendingActionReplyId(params.replyId);
  if (!parsed) {
    return {
      kind: "error",
      text: "Não reconheci esse botão. Envie a mensagem de novo.",
      status: 400,
    };
  }

  if (parsed.action === "adjust") {
    return {
      kind: "reply",
      text: "Sem problema — escreva de novo o que você quer registrar. O rascunho anterior continua guardado até você decidir.",
      data: { pendingNonce: parsed.nonce, action: "adjust" },
    };
  }

  if (parsed.action === "discard") {
    const out = await discardPendingAction({
      nonce: parsed.nonce,
      subjectKey: params.subjectKey,
    });
    if (!out.ok) {
      return { kind: "error", text: out.error, status: out.status };
    }
    return {
      kind: "reply",
      text: "Descartado. Nada foi salvo.",
      data: { action: "discard" },
    };
  }

  const confirmed = await confirmPendingAction({
    nonce: parsed.nonce,
    subjectKey: params.subjectKey,
  });
  if (!confirmed.ok) {
    // Mensagens amigáveis para o usuário final no WhatsApp.
    const friendly =
      confirmed.status === 410
        ? "Esse rascunho expirou. Mande a mensagem de novo."
        : confirmed.status === 409
          ? "Esse rascunho já foi usado."
          : confirmed.status === 403
            ? "Esse rascunho é de outra conta."
            : confirmed.error;
    return { kind: "error", text: friendly, status: confirmed.status };
  }

  const applied = await applyConfirmedPending({ confirmed: confirmed.action });
  if (!applied.ok) {
    return { kind: "error", text: applied.error, status: applied.status };
  }
  return applied.result;
}
