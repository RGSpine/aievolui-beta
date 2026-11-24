import type { CommandResult } from "@/lib/commands/types";
import { createPendingAction } from "@/lib/commands/pending-action";
import type { ChannelEnvelope } from "@/lib/commands/types";

/**
 * Rascunho de comando B2C (WhatsApp/Telegram).
 *
 * No app (`applyMode: "auto"`) a mutação acontece na hora. Em canal
 * assíncrono (`applyMode: "draft"`) nada é gravado: devolvemos um
 * `PendingAction` e a pessoa confirma pelo botão.
 *
 * O payload guarda só o necessário para reaplicar: o handler "apply" não
 * reextrai, só executa.
 */

export type B2cDraftKind =
  | "journal_apply"
  | "checkin_apply"
  | "care_item_apply"
  | "share_apply";

export type B2cDraftResult = CommandResult & { kind: "draft" };

export async function createB2cDraft(params: {
  envelope: ChannelEnvelope;
  subjectKey: string;
  intent: string;
  kind: B2cDraftKind;
  payload: Record<string, unknown>;
  summary: string;
}): Promise<B2cDraftResult> {
  const pending = await createPendingAction({
    subjectKey: params.subjectKey,
    subjectKind: "patient",
    intent: params.intent,
    channel: params.envelope.channel,
    payload: {
      kind: params.kind,
      healthProfileId: params.envelope.healthProfileId ?? null,
      ...params.payload,
    },
  });

  return {
    kind: "draft",
    text: params.summary,
    pendingActionId: pending.id,
    nonce: pending.nonce,
    expiresAt: pending.expiresAt,
    data: { intent: params.intent, kind: params.kind },
  };
}

/** Cabeçalho curto para o rascunho, parecido com o que a pessoa vê no app. */
export function draftPreview(title: string, body: string, maxChars = 320): string {
  const trimmed = body.trim();
  const shown =
    trimmed.length > maxChars ? `${trimmed.slice(0, maxChars).trimEnd()}…` : trimmed;
  return [`*${title}*`, "", shown].join("\n");
}
