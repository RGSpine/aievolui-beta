/**
 * Pauta do Diretor de Marketing: traduz **sinais reais de produto** em temas
 * de post. Regra dura: sem sinal, não se inventa pauta — o agente devolve
 * `NO_SIGNAL` e cabe ao humano escolher o tema.
 *
 * Só leitura. Nenhuma query aqui escreve no banco.
 */

import { prisma } from "@/lib/prisma";
import { normalizePlanTier } from "@/lib/plan-tier";
import type { PautaSignal, PautaSnapshot } from "@/lib/marketing/types";

const MONTH_LABEL = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  timeZone: "America/Sao_Paulo",
});

function startOfMonthUtc(reference: Date): Date {
  return new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 1));
}

function shiftMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
}

function monthLabel(date: Date): string {
  return MONTH_LABEL.format(date);
}

/**
 * Coleta os sinais que o repo já tem e que sustentam um post honesto.
 *
 * Custo: 4 queries agregadas. Não usa `getCrmOverview` (que faz reconcile
 * Stripe) — pauta não deve depender de rede.
 */
export async function collectPautaSnapshot(
  now: Date = new Date(),
): Promise<PautaSnapshot> {
  const monthStart = startOfMonthUtc(now);
  const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = shiftMonths(monthStart, -6);
  const signals: PautaSignal[] = [];

  const [partnerRows, recentEvolutions, monthlyBuckets, b2cPatients] =
    await Promise.all([
      // Parceiros (influencers) com plano gratuito — o público de CONVERSION_PRO.
      prisma.user.findMany({
        where: { isInfluencer: true, isBlocked: false },
        select: { name: true, email: true, plan: true, stripeSubscriptionId: true },
        take: 50,
      }),
      prisma.evolution.count({ where: { date: { gte: last30Days } } }),
      prisma.evolution.findMany({
        where: { date: { gte: sixMonthsAgo } },
        select: { date: true },
      }),
      prisma.patient.count({ where: { userId: { not: null }, agendaOnly: false } }),
    ]);

  const notPaying = partnerRows.filter(
    (p) =>
      !p.stripeSubscriptionId &&
      (normalizePlanTier(p.plan) === null || normalizePlanTier(p.plan) === "BASICO"),
  );
  if (notPaying.length > 0) {
    signals.push({
      kind: "PARTNERS_NOT_PAYING",
      count: notPaying.length,
      names: notPaying
        .map((p) => p.name?.trim() || p.email?.split("@")[0] || "parceiro")
        .slice(0, 6),
    });
  }

  if (recentEvolutions > 0) {
    signals.push({
      kind: "RECENT_EVOLUTIONS",
      last30Days: recentEvolutions,
      peakMonthLabel: peakMonth(monthlyBuckets.map((b) => b.date)),
    });
  } else {
    signals.push({
      kind: "NO_EVOLUTIONS_THIS_MONTH",
      monthLabel: monthLabel(monthStart),
    });
  }

  if (b2cPatients > 0) {
    signals.push({ kind: "B2C_ADOPTION", patientCount: b2cPatients });
  }

  if (signals.length === 0) {
    signals.push({ kind: "NO_SIGNAL" });
  }

  return { capturedAt: now, signals };
}

function peakMonth(dates: Date[]): string | null {
  if (dates.length === 0) return null;
  const counts = new Map<string, number>();
  for (const date of dates) {
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let bestKey: string | null = null;
  let bestCount = -1;
  for (const [key, count] of counts) {
    if (count > bestCount) {
      bestKey = key;
      bestCount = count;
    }
  }
  if (!bestKey) return null;
  const [year, month] = bestKey.split("-").map(Number);
  return monthLabel(new Date(Date.UTC(year, month, 1)));
}

/** Texto humano de um sinal — usado na UI de pauta e no prompt do LLM. */
export function describeSignal(signal: PautaSignal): string {
  switch (signal.kind) {
    case "PARTNERS_NOT_PAYING":
      return `${signal.count} parceiro(s) ainda sem plano pago (${signal.names.join(", ")}).`;
    case "CHURN_RISK":
      return `${signal.count} conta(s) em risco de churn.`;
    case "RECENT_EVOLUTIONS":
      return `${signal.last30Days} evolução(ões) nos últimos 30 dias${
        signal.peakMonthLabel ? ` — pico em ${signal.peakMonthLabel}` : ""
      }.`;
    case "NO_EVOLUTIONS_THIS_MONTH":
      return `Nenhuma evolução em ${signal.monthLabel}.`;
    case "B2C_ADOPTION":
      return `${signal.patientCount} paciente(s) B2C com conta ativa.`;
    case "NO_SIGNAL":
      return "Nenhum sinal de produto — tema precisa ser escolhido por humano.";
  }
}
