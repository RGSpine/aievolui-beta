export type PremiumFeatureId =
  | "clinical-chat"
  | "voice-agenda"
  | "agenda-reports"
  | "finance-assistant"
  | "goals"
  | "clinical-insights"
  | "visual-evolution"
  | "exam-folder-upload"
  | "priority-support";

export type PremiumRequiredPlan = "STARTER" | "PRO";

export type PremiumFeatureDef = {
  requiredPlan: PremiumRequiredPlan;
  title: string;
  description: string;
};

export const PREMIUM_FEATURES: Record<PremiumFeatureId, PremiumFeatureDef> = {
  "clinical-chat": {
    requiredPlan: "PRO",
    title: "Chat clínico",
    description:
      "Converse com IA sobre cada paciente usando evoluções, resumo clínico e exames da pasta.",
  },
  "voice-agenda": {
    requiredPlan: "STARTER",
    title: "Agenda por voz ou foto",
    description: "Marque consultas falando ou enviando uma foto — a IA organiza na sua agenda.",
  },
  "agenda-reports": {
    requiredPlan: "PRO",
    title: "Relatórios da agenda",
    description: "Pergunte por voz ou texto quantos pacientes você tem amanhã, na semana ou no feriado.",
  },
  "finance-assistant": {
    requiredPlan: "PRO",
    title: "Assistente financeiro",
    description: "Registre entradas e despesas por texto, áudio ou comprovante com IA.",
  },
  "goals": {
    requiredPlan: "STARTER",
    title: "Metas de volume",
    description: "Defina metas semanais e mensais de atendimentos e acompanhe seu progresso.",
  },
  "clinical-insights": {
    requiredPlan: "STARTER",
    title: "Perfil clínico avançado",
    description: "Insights de atuação, tags frequentes e estatísticas clínicas detalhadas.",
  },
  "visual-evolution": {
    requiredPlan: "STARTER",
    title: "Evolução visual",
    description: "Gráficos gamificados do progresso do paciente para compartilhar ou acompanhar.",
  },
  "exam-folder-upload": {
    requiredPlan: "PRO",
    title: "Upload na pasta de exames",
    description: "Anexe PDFs e imagens manualmente na pasta de exames de cada paciente.",
  },
  "priority-support": {
    requiredPlan: "PRO",
    title: "Suporte prioritário",
    description: "Atendimento via WhatsApp com resposta em até 24 horas úteis.",
  },
};

export function premiumFeatureUpsellPath(featureId: PremiumFeatureId): string {
  return `/dashboard/upgrade?feature=${featureId}`;
}

export function parsePremiumFeatureId(raw: string | null | undefined): PremiumFeatureId | null {
  if (!raw) return null;
  return raw in PREMIUM_FEATURES ? (raw as PremiumFeatureId) : null;
}

export function premiumPlanLabel(requiredPlan: PremiumRequiredPlan): string {
  return requiredPlan === "PRO" ? "Pro" : "Starter e Pro";
}

export function premiumAvailabilityMessage(requiredPlan: PremiumRequiredPlan): string {
  return requiredPlan === "PRO"
    ? "Função disponível só para usuários Pro."
    : "Função disponível só para usuários Starter e Pro.";
}

export function premiumFeatureUpsellMessage(featureId: PremiumFeatureId): string {
  const feature = PREMIUM_FEATURES[featureId];
  return `${feature.description} ${premiumAvailabilityMessage(feature.requiredPlan)}`;
}
