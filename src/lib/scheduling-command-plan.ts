import {
  reconcileSchedulingAction,
  type SchedulingCommandKind,
} from "@/lib/scheduling-command-terms";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  expandMultiDayDateExpressions,
} from "@/lib/schedule-temporal-parse";
import type {
  SchedulingIntentItem,
  SchedulingModelOutput,
} from "@/lib/scheduling-intent-schema";

export type SchedulingPlan = {
  /** Operação dominante já reconciliada com o léxico, ou null se nada acionável. */
  action: SchedulingCommandKind | null;
  create: SchedulingIntentItem[];
  reschedule: SchedulingIntentItem[];
  cancel: SchedulingIntentItem[];
  /** True quando há ao menos um item executável. */
  hasWork: boolean;
};

export type PlanSchedulingOptions = {
  now?: Date;
  timezone?: string;
};

/**
 * Um create com data composta ("terça e quinta", "próximas 8 segundas")
 * vira N itens com o mesmo paciente/hora e uma data simples cada.
 * Idempotente para expressões já simples.
 */
export function expandCreateItemsMultiDay(
  items: SchedulingIntentItem[],
  now: Date = new Date(),
  timezone: string = DEFAULT_SCHEDULE_TIMEZONE,
): SchedulingIntentItem[] {
  const out: SchedulingIntentItem[] = [];
  for (const item of items) {
    const expr = item.dateExpression?.trim();
    if (!expr) {
      out.push(item);
      continue;
    }
    const dates = expandMultiDayDateExpressions(expr, now, timezone);
    if (dates.length <= 1) {
      out.push(
        dates.length === 1 ? { ...item, dateExpression: dates[0] } : item,
      );
      continue;
    }
    for (const dateExpression of dates) {
      out.push({ ...item, dateExpression });
    }
  }
  return out;
}

function hasText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Remarcar exige destino. Quando o modelo não preenche newDate/newTime mas
 * preenche date/time, ele descreveu o destino nos campos da marcação atual —
 * caso comum em "remarque a Ana para sexta às 16h". Reinterpreta como destino.
 */
export function normalizeRescheduleItem(item: SchedulingIntentItem): SchedulingIntentItem {
  if (hasText(item.newDateExpression) || hasText(item.newTimeExpression)) {
    return item;
  }
  if (!hasText(item.dateExpression) && !hasText(item.timeExpression)) {
    return item;
  }
  // Destino herda date/time; campos da marcação atual ficam ausentes (undefined),
  // não null — alinhado ao .optional() do schema Zod.
  return {
    ...item,
    newDateExpression: item.dateExpression,
    newTimeExpression: item.timeExpression,
    dateExpression: undefined,
    timeExpression: undefined,
  };
}

/** Criar exige nome + data + horário (o horário nunca é inventado). */
export function isExecutableCreateItem(item: SchedulingIntentItem): boolean {
  return (
    hasText(item.patientNameGuess) &&
    hasText(item.dateExpression) &&
    hasText(item.timeExpression)
  );
}

/** Remarcar exige nome + destino (nova data e/ou nova hora). */
export function isExecutableRescheduleItem(item: SchedulingIntentItem): boolean {
  return (
    hasText(item.patientNameGuess) &&
    (hasText(item.newDateExpression) || hasText(item.newTimeExpression))
  );
}

/** Desmarcar exige apenas o nome; data/hora refinam qual marcação. */
export function isExecutableCancelItem(item: SchedulingIntentItem): boolean {
  return hasText(item.patientNameGuess);
}

/**
 * Distribui os itens extraídos entre criar/remarcar/desmarcar.
 *
 * A operação de cada item vem de `itemAction` quando presente (áudio misto);
 * caso contrário herda a ação global já corrigida pelo léxico determinístico.
 */
export function planSchedulingCommands(
  model: SchedulingModelOutput,
  options?: PlanSchedulingOptions,
): SchedulingPlan {
  const action = reconcileSchedulingAction({
    modelAction: model.action,
    transcript: model.transcriptOrSummary,
  });

  const plan: SchedulingPlan = {
    action,
    create: [],
    reschedule: [],
    cancel: [],
    hasWork: false,
  };

  if (!action) return plan;

  for (const raw of model.appointments) {
    const kind: SchedulingCommandKind = raw.itemAction ?? action;

    if (kind === "cancel") {
      if (isExecutableCancelItem(raw)) plan.cancel.push(raw);
      continue;
    }
    if (kind === "reschedule") {
      const item = normalizeRescheduleItem(raw);
      if (isExecutableRescheduleItem(item)) plan.reschedule.push(item);
      continue;
    }
    if (isExecutableCreateItem(raw)) plan.create.push(raw);
  }

  plan.create = expandCreateItemsMultiDay(
    plan.create,
    options?.now ?? new Date(),
    options?.timezone ?? DEFAULT_SCHEDULE_TIMEZONE,
  );

  plan.hasWork =
    plan.create.length > 0 || plan.reschedule.length > 0 || plan.cancel.length > 0;

  return plan;
}

/** Mensagem de 422 adaptada à operação que o profissional tentou. */
export function describeMissingCommandData(action: SchedulingCommandKind | null): string {
  switch (action) {
    case "reschedule":
      return "Não foi possível identificar a remarcação. Diga o paciente e o novo dia ou horário. Ex.: remarque a Karina para sexta às 16h.";
    case "cancel":
      return "Não foi possível identificar a desmarcação. Diga o nome do paciente. Ex.: desmarque a Karina de amanhã.";
    default:
      return "Não foi possível identificar marcação com paciente, data e horário. Ex.: agendar Karina hoje às 16h.";
  }
}
