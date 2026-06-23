/**
 * Limites e permissões por plano (FREE, STARTER, PRO).
 * Usado para validar criação de evoluções, pacientes e uso de áudio/imagens.
 * O Super Admin (ADMIN_EMAIL) tem acesso total independente do plano.
 */

export type PlanType = "FREE" | "STARTER" | "PRO";

/** E-mail do dono do SaaS: acesso total (limites ignorados) e painel /admin. */
export const ADMIN_EMAIL = "robertoguanaes@gmail.com";

/** Dono da plataforma (comparado sem case). */
export function isPlatformOwnerEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

/** Acesso ao painel admin e APIs administrativas: role ADMIN no banco OU e-mail do dono. */
export function hasAdminRole(role: string | null | undefined, email: string | null | undefined): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  return role === "ADMIN";
}

/**
 * E-mail para checagem de dono/admin: prioriza o da sessão Supabase; fallback no registro Prisma
 * (em deploy o JWT às vezes não inclui `email` dependendo da versão do cliente / cookies).
 */
export function resolveSessionEmail(
  authEmail: string | null | undefined,
  dbEmail: string | null | undefined
): string | null {
  const fromAuth = typeof authEmail === "string" ? authEmail.trim() : "";
  if (fromAuth) return fromAuth;
  const fromDb = typeof dbEmail === "string" ? dbEmail.trim() : "";
  return fromDb || null;
}

export interface PlanLimits {
  maxEvolutions: number;
  maxPatients: number;
  maxAudioMinutes: number;
  canAnalyzeImages: boolean;
}

/** Segundos máximos de áudio por gravação (a partir do limite em minutos). */
export function maxAudioSecondsFromLimit(maxAudioMinutes: number): number {
  if (!Number.isFinite(maxAudioMinutes)) return Number.POSITIVE_INFINITY;
  return Math.max(1, Math.round(maxAudioMinutes * 60));
}

/** Rótulo curto para cards (ex.: "30 seg", "4 min"). */
export function formatAudioLimitLabel(maxAudioMinutes: number): string {
  if (!Number.isFinite(maxAudioMinutes)) return "Ilimitado";
  const sec = Math.round(maxAudioMinutes * 60);
  if (sec < 60) return `${sec} seg`;
  return `${Math.floor(maxAudioMinutes)} min`;
}

/** Frase para toasts e mensagens (ex.: "30 segundos", "4 minutos"). */
export function formatAudioLimitPhrase(maxAudioMinutes: number): string {
  if (!Number.isFinite(maxAudioMinutes)) return "tempo ilimitado";
  const sec = Math.round(maxAudioMinutes * 60);
  if (sec < 60) return sec === 1 ? "1 segundo" : `${sec} segundos`;
  const m = Math.floor(maxAudioMinutes);
  return m === 1 ? "1 minuto" : `${m} minutos`;
}

export function formatAudioLimitPhraseFromSeconds(maxAudioSeconds: number): string {
  return formatAudioLimitPhrase(maxAudioSeconds / 60);
}

const LIMITS: Record<PlanType, PlanLimits> = {
  FREE: {
    maxEvolutions: 20,
    maxPatients: 10,
    maxAudioMinutes: 0.5,
    canAnalyzeImages: false,
  },
  STARTER: {
    maxEvolutions: 80,
    maxPatients: 100,
    maxAudioMinutes: 3,
    canAnalyzeImages: false,
  },
  PRO: {
    maxEvolutions: Infinity,
    maxPatients: Infinity,
    maxAudioMinutes: 6,
    canAnalyzeImages: true,
  },
};

/** Limites máximos para Super Admin (tudo liberado). */
const ADMIN_LIMITS: PlanLimits = {
  maxEvolutions: Infinity,
  maxPatients: Infinity,
  maxAudioMinutes: Infinity,
  canAnalyzeImages: true,
};


/**
 * Plano armazenado + flag influenciador → tier usado em limites (PRO sem Stripe).
 */
export function effectivePlanForFeatures(
  storedPlan: string | null | undefined,
  isInfluencer: boolean
): PlanType {
  if (isInfluencer) return "PRO";
  if (storedPlan === "STARTER_CLINICA") return "PRO";
  if (storedPlan === "PRO_CLINICA") return "PRO";
  return (storedPlan === "STARTER" || storedPlan === "PRO" ? storedPlan : "FREE") as PlanType;
}

/**
 * Retorna os limites do plano. Planos desconhecidos são tratados como FREE.
 * Se email === ADMIN_EMAIL, retorna limites totais (Super Admin).
 * Influenciadores recebem os mesmos limites do PRO.
 */
export function getPlanLimits(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): PlanLimits {
  if (isPlatformOwnerEmail(email)) return { ...ADMIN_LIMITS };
  const plan = effectivePlanForFeatures(userPlan, !!isInfluencer);
  return { ...LIMITS[plan] };
}

/**
 * Verifica se o usuário pode criar uma nova evolução (dentro do limite mensal).
 * Super Admin sempre pode.
 */
export function canCreateEvolution(
  userPlan: string | null | undefined,
  currentCount: number,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  const limits = getPlanLimits(userPlan, email, isInfluencer);
  return currentCount < limits.maxEvolutions;
}

/**
 * Verifica se o usuário pode adicionar um novo paciente.
 * Super Admin sempre pode.
 */
export function canAddPatient(
  userPlan: string | null | undefined,
  currentCount: number,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  const limits = getPlanLimits(userPlan, email, isInfluencer);
  return currentCount < limits.maxPatients;
}

/**
 * Verifica se o usuário pode usar análise de imagens (exames).
 * Super Admin sempre pode.
 */
export function canAnalyzeImages(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  const limits = getPlanLimits(userPlan, email, isInfluencer);
  return limits.canAnalyzeImages;
}

/**
 * Visão (imagem/PDF) no fluxo com `mergeMode` (ex.: enriquecer rascunho na geração de documentos).
 * STARTER ou PRO; FREE não. Alinha com anexos na página «Gerar documento» sem abrir IA Clínica completa na evolução.
 */
export function canUseVisionInDocumentMerge(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  return isStarterOrAbove(userPlan, email, isInfluencer);
}

/**
 * Verifica se o plano é STARTER ou superior (STARTER, PRO).
 * Features como detecção de homônimos, metas e compartilhamento gamificado
 * requerem pelo menos STARTER. Super Admin sempre tem acesso.
 */
export function isStarterOrAbove(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "STARTER" || userPlan === "PRO";
}

/**
 * Pasta de Exames no perfil do paciente: apenas PRO (Super Admin ignora).
 */
export function canUsePatientExamFolder(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "PRO";
}

/**
 * Agendar consultas por áudio ou foto na agenda: STARTER ou superior.
 */
export function canUseAgendaIntake(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  return isStarterOrAbove(userPlan, email, isInfluencer);
}

/**
 * Cores de confirmação na agenda (amarelo/verde): STARTER ou superior.
 */
export function canUseAgendaConfirmationColors(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  return isStarterOrAbove(userPlan, email, isInfluencer);
}

/**
 * Projeção financeira na agenda (valores da semana): STARTER ou superior.
 */
export function canUseAgendaFinanceProjection(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  return isStarterOrAbove(userPlan, email, isInfluencer);
}

/**
 * Relatórios curtos da agenda (voz/texto): apenas PRO.
 */
export function canUseAgendaReports(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "PRO";
}

/** @deprecated Use canUseAgendaReports — mantido para compatibilidade. */
export function canUseVoiceAgenda(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  return canUseAgendaReports(userPlan, email, isInfluencer);
}

/**
 * Agente financeiro (texto/áudio/comprovante com IA): apenas PRO.
 */
export function canUseFinanceAssistant(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "PRO";
}

/**
 * Chat clínico por paciente (contexto das evoluções + IA): apenas PRO.
 */
export function canUsePatientClinicalChat(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "PRO";
}

/**
 * Suporte prioritário (WhatsApp direto): apenas PRO.
 */
export function canUsePrioritySupport(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return userPlan === "PRO";
}

/** Aba Exames/Documentos (listar e ver PDFs gerados): FREE, STARTER e PRO. */
export function canAccessPatientDocumentsTab(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  const p = effectivePlanForFeatures(userPlan, !!isInfluencer);
  return p === "FREE" || p === "STARTER" || p === "PRO";
}

/** Limite mensal de documentos gerados por IA no plano FREE (mês civil UTC). */
export const FREE_AI_DOCUMENTS_PER_MONTH = 5;

/**
 * Buscas de evidência externa (PubMed/Perplexity) no chat clínico PRO — mês civil UTC.
 * Cada resposta do assistente que consultou literatura conta 1 (não cada chamada Perplexity).
 */
export const PRO_CLINICAL_CHAT_EVIDENCE_SEARCHES_PER_MONTH = 40;

/** Limite efetivo (env `CLINICAL_CHAT_EVIDENCE_MONTHLY_LIMIT` sobrescreve o padrão). */
export function getClinicalChatEvidenceMonthlyLimit(): number {
  const raw = process.env.CLINICAL_CHAT_EVIDENCE_MONTHLY_LIMIT?.trim();
  if (raw) {
    const n = parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return PRO_CLINICAL_CHAT_EVIDENCE_SEARCHES_PER_MONTH;
}

/** Dono da plataforma e influenciadores: sem teto de buscas de evidência. */
export function isClinicalChatEvidenceQuotaUnlimited(
  email?: string | null,
  isInfluencer?: boolean,
): boolean {
  if (isPlatformOwnerEmail(email)) return true;
  if (isInfluencer) return true;
  return false;
}

export function isFreePlanForDocumentQuota(
  userPlan: string | null | undefined,
  email?: string | null,
  isInfluencer?: boolean
): boolean {
  if (isPlatformOwnerEmail(email)) return false;
  if (isInfluencer) return false;
  return effectivePlanForFeatures(userPlan, !!isInfluencer) === "FREE";
}
