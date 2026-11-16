import {
  ageInMonths,
  parseCareContext,
  type CareContext,
} from "@/lib/b2c/care-context";
import {
  DEFAULT_CARE_SCHEDULE_PROVIDERS,
} from "./providers";
import type {
  CareReferenceItem,
  CareScheduleProvider,
} from "./types";

export type CareScheduleSyncPlan = {
  providerId: string;
  referenceCode: string;
  kind: CareReferenceItem["kind"];
  title: string;
  description: string | null;
  dueAt: Date | null;
  windowStart: Date | null;
  windowEnd: Date | null;
  metadata: Record<string, unknown> | null;
};

function addDays(base: Date, days: number): Date {
  const d = new Date(base.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function dateOnlyUtc(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

const MAX_FUTURE_DAYS = 365 * 8;

/**
 * Calcula os itens de cronograma relativos à âncora do perfil.
 * Âncora: DUM (gestação) ou data de nascimento/parto.
 * Só inclui itens com vencimento até ~8 anos à frente — evita calendário infinito.
 */
export function planCareScheduleForProfile(params: {
  relationship?: string | null;
  dateOfBirth?: Date | null;
  careContext?: CareContext | null;
  now?: Date;
  providers?: CareScheduleProvider[];
}): CareScheduleSyncPlan[] {
  const now = params.now ?? new Date();
  const ctx = params.careContext ?? null;
  const ageMonths = ageInMonths(params.dateOfBirth, now);
  const hasPregnancy = Boolean(ctx?.dum || ctx?.gestationalWeeks != null);
  const hasDelivery = Boolean(ctx?.deliveryDate);

  const target = {
    lifeStage: ctx?.lifeStage ?? null,
    relationship: params.relationship ?? null,
    ageMonths,
    hasPregnancy,
    hasDelivery,
  };

  const providers = params.providers ?? DEFAULT_CARE_SCHEDULE_PROVIDERS;
  const out: CareScheduleSyncPlan[] = [];

  for (const provider of providers) {
    if (!provider.appliesTo(target)) continue;

    let anchor: Date | null = null;
    if (provider.id === "prenatal-brasil" && hasPregnancy) {
      anchor = ctx?.dum
        ? new Date(`${ctx.dum}T12:00:00.000Z`)
        : (params.dateOfBirth ?? null);
    } else if (params.dateOfBirth) {
      anchor = new Date(params.dateOfBirth.getTime());
    } else if (ctx?.deliveryDate) {
      anchor = new Date(`${ctx.deliveryDate}T12:00:00.000Z`);
    }
    if (!anchor || Number.isNaN(anchor.getTime())) continue;

    for (const item of provider.items) {
      const dueAt = dateOnlyUtc(addDays(anchor, item.ageDaysOffset));
      if (dueAt.getTime() > addDays(now, MAX_FUTURE_DAYS).getTime()) continue;
      const windowStart = dateOnlyUtc(
        addDays(dueAt, -item.windowDaysBefore),
      );
      const windowEnd = dateOnlyUtc(addDays(dueAt, item.windowDaysAfter));
      out.push({
        providerId: provider.id,
        referenceCode: item.referenceCode,
        kind: item.kind,
        title: item.title,
        description: item.description ?? null,
        dueAt,
        windowStart,
        windowEnd,
        metadata: (item.metadata as Record<string, unknown> | null) ?? {
          provider: provider.id,
        },
      });
    }
  }

  return out.sort((a, b) => {
    const at = a.dueAt?.getTime() ?? 0;
    const bt = b.dueAt?.getTime() ?? 0;
    return at - bt;
  });
}

/** Parse defensivo do careContext vindo do Prisma. */
export function careContextFromProfile(raw: unknown): CareContext | null {
  return parseCareContext(raw);
}
