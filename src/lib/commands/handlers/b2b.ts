import { AppointmentSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { registerCommandHandler } from "@/lib/commands/registry";
import {
  markPendingActionApplied,
  type ResolvePendingActionResult,
} from "@/lib/commands/pending-action";
import type { CommandHandlerContext, CommandResult } from "@/lib/commands/types";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { describeMissingCommandData } from "@/lib/scheduling-command-plan";
import { schedulingModelOutputSchema } from "@/lib/scheduling-intent-schema";
import { yieldVoiceModelOutputSchema } from "@/lib/marketplace/yield-voice-schema";
import { DEFAULT_YIELD_CONFIG } from "@/lib/marketplace/yield-schema";

function audioFormDataFromEnvelope(
  ctx: CommandHandlerContext,
): FormData | { error: CommandResult } {
  const audioPart = (ctx.envelope.media ?? []).find(
    (m) => m.kind === "audio" && m.data,
  );
  if (!audioPart?.data) {
    return {
      error: {
        kind: "error",
        text: "Envie um áudio de comando.",
        status: 400,
      },
    };
  }
  const mime = (audioPart.mimeType || "audio/webm").split(";")[0]!.trim();
  const bytes = Buffer.from(audioPart.data, "base64");
  const form = new FormData();
  form.set("mode", "audio");
  form.set(
    "audio",
    new File([bytes], "command.audio", { type: mime || "audio/webm" }),
  );
  return form;
}

function intakeToCommandResult(result: {
  ok: boolean;
  error?: string;
  status?: number;
  summary?: string | null;
  confidenceOverall?: number | null;
  action?: string | null;
  pending?: { id: string; nonce: string; expiresAt: string };
  [key: string]: unknown;
}): CommandResult {
  if (!result.ok) {
    return {
      kind: "error",
      text: result.error ?? "Falha no comando.",
      status: result.status ?? 500,
      data: {
        summary: result.summary ?? null,
        confidenceOverall: result.confidenceOverall ?? null,
      },
    };
  }
  if (result.pending) {
    return {
      kind: "draft",
      text: result.summary ?? "Revise e confirme.",
      pendingActionId: result.pending.id,
      nonce: result.pending.nonce,
      expiresAt: result.pending.expiresAt,
      data: {
        action: result.action,
        confidenceOverall: result.confidenceOverall,
      },
    };
  }
  const { ok: _ok, ...data } = result;
  return {
    kind: "reply",
    text: result.summary ?? "Comando aplicado.",
    data,
  };
}

async function handleAgendaIntake(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  const form = audioFormDataFromEnvelope(ctx);
  if ("error" in form) return form.error;

  const { processAgendaIntakeForUser } = await import(
    "@/server/services/agenda-intake"
  );
  const result = await processAgendaIntakeForUser(
    {
      id: ctx.envelope.subjectKey,
      plan: "PROFISSIONAL",
      email: null,
      sessionEmail: null,
      isInfluencer: false,
    },
    form,
    {
      activeIntraUser: null,
      applyMode: ctx.envelope.applyMode,
      channel: ctx.envelope.channel,
    },
  );
  return intakeToCommandResult(result);
}

async function handleYieldIntake(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  const form = audioFormDataFromEnvelope(ctx);
  if ("error" in form) return form.error;

  const { processYieldIntakeForUser } = await import(
    "@/server/services/yield-intake"
  );
  const result = await processYieldIntakeForUser(
    {
      id: ctx.envelope.subjectKey,
      plan: "PREMIUM",
      email: null,
      isInfluencer: false,
    },
    form,
    {
      applyMode: ctx.envelope.applyMode,
      channel: ctx.envelope.channel,
    },
  );
  return intakeToCommandResult(result);
}

async function handleFinanceExtractStub(
  ctx: CommandHandlerContext,
): Promise<CommandResult> {
  const hasMedia = (ctx.envelope.media ?? []).length > 0;
  const text = ctx.envelope.text?.trim();
  if (!hasMedia && !text) {
    return {
      kind: "error",
      text: "Envie áudio, foto do comprovante ou texto do lançamento.",
      status: 400,
    };
  }
  return {
    kind: "reply",
    text: "Financeiro: use /api/office-finance/extract ou /api/finance-agent no app. Handler do bus preparado para Onda 2.",
    data: { stub: true, intent: "b2b.finance_extract" },
  };
}

async function handleEvolutionStub(): Promise<CommandResult> {
  return {
    kind: "reply",
    text: "Evolução por comando: use Nova Evolução no app. Stub do bus pronto para Onda 2 (WhatsApp).",
    data: { stub: true, intent: "b2b.evolution_stub" },
  };
}

async function handleDocumentsStub(): Promise<CommandResult> {
  return {
    kind: "reply",
    text: "Documentos clínicos: geração continua no app; no WhatsApp o PDF sairá por link assinado (Onda 2).",
    data: { stub: true, intent: "b2b.documents_stub" },
  };
}

/**
 * Aplica PendingAction de agenda/yield após Confirmar (sem re-extrair).
 */
export async function applyConfirmedB2bPending(params: {
  subjectKey: string;
  pendingId: string;
  payload: Record<string, unknown>;
}): Promise<CommandResult> {
  const kind = params.payload.kind;
  if (kind === "agenda_apply") {
    const modelParse = schedulingModelOutputSchema.safeParse(params.payload.model);
    if (!modelParse.success) {
      return { kind: "error", text: "Payload de agenda inválido.", status: 400 };
    }
    const { applySchedulingIntent } = await import(
      "@/server/services/agenda-voice-commands"
    );
    const patients = await prisma.patient.findMany({
      where: { userId: params.subjectKey, ...clinicalPatientWhere },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const catalogServices = await prisma.professionalService.findMany({
      where: { userId: params.subjectKey, active: true },
      select: { id: true, name: true, defaultPriceCents: true },
    });
    const resources = await prisma.serviceSpace.findMany({
      where: { userId: params.subjectKey, active: true },
      select: { id: true, name: true },
    });
    const outcome = await applySchedulingIntent({
      professionalUserId: params.subjectKey,
      patients,
      model: modelParse.data,
      source: AppointmentSource.VOICE,
      catalogServices,
      resources,
      activeIntraUser: null,
    });
    if (!outcome.plan.hasWork) {
      return {
        kind: "error",
        text: describeMissingCommandData(outcome.plan.action),
        status: 422,
      };
    }
    await markPendingActionApplied({
      id: params.pendingId,
      result: {
        action: outcome.plan.action,
        created: outcome.created.length,
        rescheduled: outcome.rescheduled.length,
        cancelled: outcome.cancelled.length,
      },
    });
    return {
      kind: "reply",
      text: `Confirmado: ${outcome.plan.action}.`,
      data: {
        created: outcome.created.length,
        rescheduled: outcome.rescheduled.length,
        cancelled: outcome.cancelled.length,
      },
    };
  }

  if (kind === "yield_apply") {
    const modelParse = yieldVoiceModelOutputSchema.safeParse(params.payload.model);
    if (!modelParse.success) {
      return { kind: "error", text: "Payload de yield inválido.", status: 400 };
    }
    const { applyYieldVoiceIntent } = await import(
      "@/lib/marketplace/yield-voice-apply"
    );
    const outcome = await applyYieldVoiceIntent({
      model: modelParse.data,
      currentConfig:
        (params.payload.config as typeof DEFAULT_YIELD_CONFIG | undefined) ??
        DEFAULT_YIELD_CONFIG,
    });
    await markPendingActionApplied({
      id: params.pendingId,
      result: { action: outcome.action, errors: outcome.errors },
    });
    return {
      kind: "reply",
      text: outcome.summary ?? "Gestão inteligente confirmada.",
      data: { action: outcome.action, errors: outcome.errors },
    };
  }

  return {
    kind: "error",
    text: "Tipo de pending B2B desconhecido.",
    status: 400,
  };
}

export async function confirmAndApplyB2bPending(
  confirmed: Extract<ResolvePendingActionResult, { ok: true }>["action"],
): Promise<CommandResult> {
  return applyConfirmedB2bPending({
    subjectKey: confirmed.subjectKey,
    pendingId: confirmed.id,
    payload: confirmed.payload,
  });
}

export function registerB2bHandlers(): void {
  registerCommandHandler("b2b.agenda_intake", handleAgendaIntake);
  registerCommandHandler("b2b.yield_intake", handleYieldIntake);
  registerCommandHandler("b2b.finance_extract", handleFinanceExtractStub);
  registerCommandHandler("b2b.evolution_stub", handleEvolutionStub);
  registerCommandHandler("b2b.documents_stub", handleDocumentsStub);
}
