import type { MeProfile } from "@/lib/api-client";

const NEAR_RATIO = 0.85;

export type PlanUsageWarning = {
  kind: "evolutions" | "patients";
  atLimit: boolean;
  title: string;
  message: string;
};

/** Espelho leve do banner web (≥85% ou esgotado). Premium não gera aviso. */
export function getMobilePlanUsageWarnings(me: MeProfile): PlanUsageWarning[] {
  if (me.plan.effective === "PREMIUM") return [];

  const warnings: PlanUsageWarning[] = [];
  const evoLimit = me.usage.evolutionsLimit;
  const evoUsed = me.usage.evolutionsUsedThisMonth;
  if (Number.isFinite(evoLimit) && evoLimit > 0) {
    if (evoUsed >= evoLimit) {
      warnings.push({
        kind: "evolutions",
        atLimit: true,
        title: "Limite de evoluções atingido",
        message: `Você usou ${evoUsed} de ${evoLimit} evoluções/mês. Faça upgrade no site para continuar.`,
      });
    } else if (evoUsed >= Math.ceil(evoLimit * NEAR_RATIO)) {
      warnings.push({
        kind: "evolutions",
        atLimit: false,
        title: "Quase no limite de evoluções",
        message: `Você já usou ${evoUsed} de ${evoLimit} evoluções neste ciclo.`,
      });
    }
  }

  const patLimit = me.usage.patientsLimit;
  const patUsed = me.usage.patientsUsed;
  if (Number.isFinite(patLimit) && patLimit > 0) {
    if (patUsed >= patLimit) {
      warnings.push({
        kind: "patients",
        atLimit: true,
        title: "Limite de pacientes atingido",
        message: `Você usou ${patUsed} de ${patLimit} pacientes do plano.`,
      });
    } else if (patUsed >= Math.ceil(patLimit * NEAR_RATIO)) {
      warnings.push({
        kind: "patients",
        atLimit: false,
        title: "Quase no limite de pacientes",
        message: `Você já usou ${patUsed} de ${patLimit} pacientes cadastrados.`,
      });
    }
  }

  return warnings;
}
