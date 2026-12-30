/**
 * FILA DE RISCO DO PROFISSIONAL — como um alerta do Red Flag Detector aparece
 * na caixa do dashboard.
 *
 * PROBLEMA QUE RESOLVE
 * Antes, um alerta HIGH/CRITICAL entrava em `SharedHealthUpdate` igual a um
 * compartilhamento de vacina: mesmo título genérico, mesma prioridade `high`
 * que um item `INBOX` comum. O profissional só descobria a piora abrindo o item
 * — e pior, disputava atenção com rotina no mesmo bloco.
 *
 * PRINCÍPIOS
 *
 * 1. **CRITICAL ganha o topo, sempre.** Um relato com dor torácica não pode
 *    aparecer abaixo de "plano perto do fim". A ordenação é por severidade
 *    primeiro, depois por data.
 *
 * 2. **O texto tem que dizer o que fazer.** "Informação nova — Maria" não é
 *    acionável. O título do alerta diz a severidade e o sinal; o corpo já vem
 *    montado por `journal-alert.ts`.
 *
 * 3. **Não inventar urgência.** Compartilhamento sem `triageSeverity` continua
 *    exatamente como era. Só o que o detector classificou como HIGH/CRITICAL
 *    vira `clinical_alert`.
 */
import type { DashboardNotificationItem } from "@/lib/dashboard-notifications";

export type TriageSeverity = "CRITICAL" | "HIGH" | "MEDIUM";

/** Só estes viram alerta na fila. MEDIUM é registro, não interrupção. */
export const ALERT_SEVERITIES: readonly TriageSeverity[] = ["CRITICAL", "HIGH"] as const;

export function isAlertSeverity(
  value: string | null | undefined,
): value is "CRITICAL" | "HIGH" {
  return value === "CRITICAL" || value === "HIGH";
}

/**
 * Prioridade na caixa.
 *
 * O tipo `DashboardNotificationItem["priority"]` só conhece `high | medium | low`
 * — estender o enum obrigaria a mexer no componente da caixa. Em vez disso,
 * CRITICAL e HIGH usam `high` e a precedência entre eles vem de
 * `compareByClinicalRisk`, aplicado como segundo critério de ordenação.
 * Resultado prático: CRITICAL fica acima de HIGH, que fica acima de qualquer
 * `medium` — sem mudar o contrato visual existente.
 */
export function alertPriority(
  _severity: "CRITICAL" | "HIGH",
): NonNullable<DashboardNotificationItem["priority"]> {
  return "high";
}

/**
 * Título acionável. O `title` gravado no banco ("ALERTA: relato com sinal de
 * alarme crítico") é sobre o evento; aqui o título é sobre o PACIENTE — que é
 * como o profissional pensa ("quem eu preciso ver agora").
 */
export function alertTitle(params: {
  severity: "CRITICAL" | "HIGH";
  patientName: string;
  contextHint?: string;
}): string {
  const who = `${params.patientName}${params.contextHint ?? ""}`;
  return params.severity === "CRITICAL"
    ? `Urgente — ${who}`
    : `Revisar hoje — ${who}`;
}

/**
 * Corpo: o sinal detectado, sem repetir o texto do alerta gravado. Truncado
 * porque a caixa tem duas linhas.
 */
export function alertBody(params: {
  severity: "CRITICAL" | "HIGH";
  summary: string | null | undefined;
  body: string;
}): string {
  const signal = (params.summary ?? "").trim();
  if (signal) return signal.slice(0, 160);
  // Fallback: primeira linha útil do corpo gravado. Pula o cabeçalho
  // (`Paciente:`, `Data do relato:`, `Severidade:`), que é metadado que a caixa
  // já mostra em outro lugar — repetir "Severidade: HIGH" no corpo é ruído.
  const META_LINE = /^(?:paciente|data do relato|severidade|comparad[oa] com registro)\s*:/i;
  const line = params.body
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !META_LINE.test(l));
  return (line ?? (params.severity === "CRITICAL" ? "Sinal de alarme crítico." : "Piora relatada.")).slice(0, 160);
}

/**
 * Ordenação da fila: severidade clínica → data desc.
 *
 * Devolve comparador para `Array.prototype.sort`. Extraído para que a regra
 * "CRITICAL antes de tudo" fique testável sem montar a caixa inteira.
 */
export function compareByClinicalRisk(
  a: { severity?: "CRITICAL" | "HIGH" | null; sortAt: string },
  b: { severity?: "CRITICAL" | "HIGH" | null; sortAt: string },
): number {
  const rank = (s?: "CRITICAL" | "HIGH" | null) =>
    s === "CRITICAL" ? 0 : s === "HIGH" ? 1 : 2;
  const diff = rank(a.severity) - rank(b.severity);
  if (diff !== 0) return diff;
  return b.sortAt.localeCompare(a.sortAt);
}
