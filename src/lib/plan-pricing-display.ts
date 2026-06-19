import {
  formatAudioLimitLabel,
  getPlanLimits,
  type PlanLimits,
  FREE_AI_DOCUMENTS_PER_MONTH,
} from "@/lib/plan-limits";
import { PRO_PRIORITY_SUPPORT_SLA_LABEL } from "@/lib/pro-priority-support";

export const PRICING = {
  STARTER: { monthly: "49,90", annualPerMonth: "39,90", annualTotal: "478,80" },
  PRO: { monthly: "87,90", annualPerMonth: "69,90", annualTotal: "838,80" },
} as const;

export function formatLimit(value: number): string {
  return value === Infinity ? "Ilimitado" : String(value);
}

/** Benefícios exibidos nos cards (valores numéricos vêm de `plan-limits`). */
export function freePlanFeatures(limits: PlanLimits): string[] {
  return [
    `Até ${formatAudioLimitLabel(limits.maxAudioMinutes)} de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Áudio, texto e upload de exames/fotos na evolução",
    "Lista de pacientes e resumo clínico básico",
    "Organização manual de pacientes",
    "Estatísticas básicas (totais, períodos, médias)",
    "Exportação em PDF simples",
    `Aba Exames/Documentos no paciente; até ${FREE_AI_DOCUMENTS_PER_MONTH} documentos gerados por IA/mês (UTC)`,
  ];
}

export function starterPlanFeatures(limits: PlanLimits): string[] {
  return [
    `Até ${formatAudioLimitLabel(limits.maxAudioMinutes)} de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Áudio, texto e upload de exames/fotos na evolução",
    "Perfil Clínico detalhado na aba do paciente",
    "Alerta de homônimos e pacientes parecidos",
    "Estatísticas avançadas, perfil de atuação e metas",
    "Evolução Visual (compartilhamento gráfico gamificado)",
    "Documentos gerados por IA ilimitados (aba Exames/Documentos)",
    "Agenda semanal com agendamento por áudio ou foto",
    "Cores de confirmação na agenda (amarelo/verde)",
    "Gerar marcações em lote a partir de tratamento/plano (financeiro)",
    "Projeção financeira da semana na agenda (consultas vs. plano)",
  ];
}

export function proPlanFeatures(limits: PlanLimits): string[] {
  return [
    `Até ${formatAudioLimitLabel(limits.maxAudioMinutes)} de áudio por evolução`,
    `${formatLimit(limits.maxEvolutions)} evoluções/mês`,
    `${formatLimit(limits.maxPatients)} pacientes`,
    "Tudo do plano Starter (inclui Evolução Visual, metas e alertas)",
    "Upload manual na Pasta de Exames (PDF/imagem por paciente), além dos documentos por IA",
    "Relatórios da agenda por voz ou texto (ex.: quantos pacientes amanhã)",
    "Assistente financeiro",
    `Suporte prioritário via WhatsApp (resposta ${PRO_PRIORITY_SUPPORT_SLA_LABEL})`,
  ];
}

export { getPlanLimits };
