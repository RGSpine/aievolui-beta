import {
  classifyB2cOrchestratorRisk,
  emergencyReplyForPackage,
} from "@/lib/b2c/orchestrator-risk";
import { getCommandHandler } from "@/lib/commands/registry";
import {
  channelEnvelopeSchema,
  commandIntentSchema,
  type ChannelEnvelope,
  type CommandIntent,
  type CommandResult,
} from "@/lib/commands/types";

/**
 * Resolve intenção a partir do texto (B2C) ou usa intent explícita.
 * R2 sempre curto-circuita sem LLM.
 */
export function resolveCommandIntent(params: {
  envelope: ChannelEnvelope;
  explicitIntent?: CommandIntent;
}): CommandIntent {
  if (params.explicitIntent) return params.explicitIntent;

  const text = params.envelope.text?.trim() ?? "";
  if (!text) {
    if (params.envelope.media?.some((m) => m.kind === "audio")) {
      return params.envelope.subjectKind === "professional"
        ? "b2b.agenda_intake"
        : "b2c.health_intake";
    }
    if (params.envelope.media?.some((m) => m.kind === "image" || m.kind === "pdf")) {
      return params.envelope.subjectKind === "patient"
        ? "b2c.health_intake"
        : "b2b.finance_extract";
    }
    return params.envelope.subjectKind === "professional"
      ? "b2b.agenda_intake"
      : "b2c.health_chat";
  }

  if (params.envelope.subjectKind === "patient") {
    const decision = classifyB2cOrchestratorRisk(text);
    if (decision.risk === "R2" || decision.intent === "emergency") {
      return "system.emergency_r2";
    }
    if (/\b(relato|diario|diário|journal)\b/i.test(text)) {
      return "b2c.health_journal";
    }
    if (/\b(exame|laudo|consulta|gravacao|gravação)\b/i.test(text)) {
      return "b2c.health_intake";
    }
    if (
      /\b(preco|preço|oferta|farmacia|farmácia|comprar|afiliado)\b/i.test(text)
    ) {
      return "commerce.compare_prices";
    }
    return "b2c.health_chat";
  }

  // Profissional: léxico mínimo até o canal WhatsApp (Onda 2).
  if (/\b(yield|ociosidade|gestao inteligente|gestão inteligente)\b/i.test(text)) {
    return "b2b.yield_intake";
  }
  if (/\b(despesa|receita|lancamento|lançamento|caixa)\b/i.test(text)) {
    return "b2b.finance_extract";
  }
  if (/\b(evolucao|evolução|gravar sessao|gravar sessão)\b/i.test(text)) {
    return "b2b.evolution_stub";
  }
  if (/\b(documento|atestado|laudo|recibo|pdf)\b/i.test(text)) {
    return "b2b.documents_stub";
  }
  return "b2b.agenda_intake";
}

export async function dispatchCommand(params: {
  envelope: unknown;
  explicitIntent?: CommandIntent;
}): Promise<CommandResult> {
  const parsed = channelEnvelopeSchema.safeParse(params.envelope);
  if (!parsed.success) {
    return {
      kind: "error",
      text: "Envelope de comando inválido.",
      status: 400,
      data: { issues: parsed.error.flatten() },
    };
  }

  const envelope = parsed.data;
  const intent = resolveCommandIntent({
    envelope,
    explicitIntent: params.explicitIntent,
  });

  if (intent === "system.emergency_r2") {
    const handler = getCommandHandler("system.emergency_r2");
    if (handler) {
      return handler({ envelope, intent });
    }
    const decision = classifyB2cOrchestratorRisk(envelope.text ?? "");
    return {
      kind: "reply",
      text: emergencyReplyForPackage(decision.emergencyPackage),
    };
  }

  const intentCheck = commandIntentSchema.safeParse(intent);
  if (!intentCheck.success) {
    return {
      kind: "error",
      text: "Intenção não suportada.",
      status: 400,
    };
  }

  const handler = getCommandHandler(intent);
  if (!handler) {
    return {
      kind: "error",
      text: `Nenhum handler registrado para ${intent}.`,
      status: 501,
    };
  }

  return handler({ envelope, intent });
}
