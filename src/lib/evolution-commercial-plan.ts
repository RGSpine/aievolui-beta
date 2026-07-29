/**
 * Sinais comerciais de plano/pacote extraídos da evolução (áudio/texto).
 * Distintos de professionalActions clínicos — alimentam Consultório Financeiro e Agenda.
 */

import { z } from "zod";
import { sanitizeText } from "@/lib/sanitize";
import type { ProfessionalActionsStored } from "@/lib/evolution-artifacts";
import type { EvolutionServiceSuggestion } from "@/lib/evolution-service-suggestion";
import { detectEvolutionServiceSuggestion } from "@/lib/evolution-service-suggestion";

export const commercialCarePlanSchema = z.object({
  /** Paciente contratou / já tem plano ou pacote de sessões (afirmação no material). */
  contracted: z.boolean().optional(),
  purchaseType: z.enum(["SINGLE", "PACKAGE"]).optional(),
  sessionCount: z.number().int().min(1).max(200).optional(),
  /** Nome aproximado do serviço citado (para match no catálogo). */
  serviceNameHint: z.string().max(200).optional(),
  /**
   * Esta evolução/consulta é sessão de um plano já contratado (não venda avulsa).
   * Quando true e já houver pacote, a Agenda deve preferir TREATMENT_PLAN.
   */
  thisVisitIsPlanSession: z.boolean().optional(),
  /** Trecho curto que fundamenta a detecção (sem inventar). */
  evidence: z.string().max(500).optional(),
});

export type CommercialCarePlan = z.infer<typeof commercialCarePlanSchema>;

const PLAN_REMINDER_STORAGE_PREFIX = "aievolui:commercial-plan-reminder:";

export type CommercialPlanReminderPayload = {
  sessionCount?: number;
  purchaseType?: "SINGLE" | "PACKAGE";
  serviceNameHint?: string;
  evidence?: string;
  createdAt: string;
};

export function parseCommercialCarePlan(raw: unknown): CommercialCarePlan | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const root = raw as Record<string, unknown>;
  const candidate = root.commercialCarePlan ?? root.carePlanCommercial;
  const parsed = commercialCarePlanSchema.safeParse(candidate);
  if (!parsed.success) return undefined;
  const data = parsed.data;
  if (
    data.contracted !== true &&
    data.thisVisitIsPlanSession !== true &&
    data.purchaseType == null &&
    data.sessionCount == null &&
    !data.serviceNameHint?.trim()
  ) {
    return undefined;
  }
  return {
    contracted: data.contracted,
    purchaseType: data.purchaseType,
    sessionCount: data.sessionCount,
    serviceNameHint: data.serviceNameHint
      ? sanitizeText(data.serviceNameHint).slice(0, 200)
      : undefined,
    thisVisitIsPlanSession: data.thisVisitIsPlanSession,
    evidence: data.evidence ? sanitizeText(data.evidence).slice(0, 500) : undefined,
  };
}

/** Heurística no texto quando a LLM omite commercialCarePlan. */
export function detectCommercialCarePlanFromText(text: string): CommercialCarePlan | undefined {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (normalized.trim().length < 12) return undefined;

  const packageMatch = normalized.match(
    /(?:plano|pacote|programa)\s+(?:de\s+)?(?:atendimento\s+)?(?:de\s+)?(\d{1,3})\s*(?:sess(?:ao|oes)|atendimentos?|consultas?)/,
  );
  const sessionsOnly = normalized.match(
    /(?:contratou|adquiriu|comprou|fechou|assinou).{0,40}?(\d{1,3})\s*(?:sess(?:ao|oes)|atendimentos?|consultas?)/,
  );
  const sessionCountRaw = packageMatch?.[1] ?? sessionsOnly?.[1];
  const sessionCount = sessionCountRaw ? Number(sessionCountRaw) : undefined;
  const contracted =
    Boolean(packageMatch || sessionsOnly) ||
    /(?:contratou|adquiriu|comprou|fechou)\s+(?:um\s+)?(?:plano|pacote)/.test(normalized);

  const thisVisitIsPlanSession =
    /(?:sessao|consulta)\s+(?:do|de)\s+plano/.test(normalized) ||
    /(?:usando|usar|consumir)\s+(?:o\s+)?(?:plano|pacote)/.test(normalized) ||
    (contracted && /hoje\s+(?:foi|e)\s+(?:a\s+)?(?:primeira|1[aª]?)\s+sessao/.test(normalized));

  if (!contracted && !thisVisitIsPlanSession && !(sessionCount && sessionCount >= 2)) {
    return undefined;
  }

  const purchaseType =
    (sessionCount != null && sessionCount >= 2) || contracted ? "PACKAGE" : undefined;

  return {
    contracted: contracted || undefined,
    purchaseType,
    sessionCount:
      sessionCount != null && Number.isFinite(sessionCount) && sessionCount >= 1
        ? sessionCount
        : undefined,
    thisVisitIsPlanSession: thisVisitIsPlanSession || undefined,
    evidence: packageMatch?.[0] ?? sessionsOnly?.[0],
  };
}

export function mergeCommercialCarePlans(
  fromLlm: CommercialCarePlan | undefined,
  fromText: CommercialCarePlan | undefined,
): CommercialCarePlan | undefined {
  if (!fromLlm && !fromText) return undefined;
  return {
    contracted: fromLlm?.contracted ?? fromText?.contracted,
    purchaseType: fromLlm?.purchaseType ?? fromText?.purchaseType,
    sessionCount: fromLlm?.sessionCount ?? fromText?.sessionCount,
    serviceNameHint: fromLlm?.serviceNameHint ?? fromText?.serviceNameHint,
    thisVisitIsPlanSession:
      fromLlm?.thisVisitIsPlanSession ?? fromText?.thisVisitIsPlanSession,
    evidence: fromLlm?.evidence ?? fromText?.evidence,
  };
}

/** Remove action items que só lembram de cadastrar/registrar o plano já reconhecido. */
export function stripCommercialRegistrationActions(
  actions: ProfessionalActionsStored | undefined,
  plan: CommercialCarePlan | undefined,
): ProfessionalActionsStored | undefined {
  if (!actions?.items.length) return actions;
  if (!plan?.contracted && plan?.purchaseType !== "PACKAGE") return actions;

  const filtered = actions.items.filter((item) => {
    const label = item.label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    const isCommercialOnly =
      /(cadastrar|registrar|lancar|vincular|criar).{0,40}(plano|pacote|venda|servico)/.test(
        label,
      ) ||
      /(lembrar|nao esquecer).{0,40}(plano|pacote|sessoe)/.test(label) ||
      /^(plano|pacote)\s+(de\s+)?\d+\s*sess/.test(label);
    return !isCommercialOnly;
  });

  if (filtered.length === actions.items.length) return actions;
  return { v: 1, items: filtered };
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Unifica sinónimos comerciais para comparação (sessões ≈ atendimentos ≈ consultas). */
export function normalizeCatalogSynonyms(value: string): string {
  return normalizeForMatch(value)
    .replace(/\bsessoes\b/g, "atendimentos")
    .replace(/\bsessao\b/g, "atendimento")
    .replace(/\bconsultas\b/g, "atendimentos")
    .replace(/\bconsulta\b/g, "atendimento")
    .replace(/\bvisitas\b/g, "atendimentos")
    .replace(/\bvisita\b/g, "atendimento")
    .replace(/\bencontros\b/g, "atendimentos")
    .replace(/\bencontro\b/g, "atendimento");
}

/** Extrai N de nomes como «Plano de 4 Atendimentos» / «Pacote 8 sessões». */
export function extractSessionCountFromServiceName(name: string): number | null {
  const n = normalizeCatalogSynonyms(name);
  const m =
    n.match(
      /(?:plano|pacote|programa)\s+(?:especifico\s+)?(?:de\s+)?(?:reabilitacao\s+)?(?:de\s+)?(\d{1,3})\s*atendimentos?\b/,
    ) ??
    n.match(/\b(\d{1,3})\s*atendimentos?\b/) ??
    n.match(/(?:plano|pacote|programa).{0,24}?\b(\d{1,3})\b/);
  if (!m?.[1]) return null;
  const count = Number(m[1]);
  return Number.isFinite(count) && count >= 2 && count <= 200 ? count : null;
}

function matchServiceBySessionCount(
  sessionCount: number,
  services: Array<{ id: string; name: string; defaultPriceCents: number }>,
): { id: string; name: string; defaultPriceCents: number } | null {
  const candidates = services.filter(
    (service) => extractSessionCountFromServiceName(service.name) === sessionCount,
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0]!;

  const planLike = candidates.filter((service) =>
    /(?:plano|pacote|programa)\b/.test(normalizeForMatch(service.name)),
  );
  if (planLike.length === 1) return planLike[0]!;
  // Ambíguo (ex.: dois «plano de 4…») — não inventar match.
  return null;
}

function matchServiceByHint(
  hint: string | undefined,
  services: Array<{ id: string; name: string; defaultPriceCents: number }>,
  sessionCount?: number,
): { id: string; name: string; defaultPriceCents: number } | null {
  if (!hint?.trim() || services.length === 0) return null;
  const needle = normalizeCatalogSynonyms(hint);
  if (needle.length < 3) return null;

  // «fisioterapia» sozinha é demasiado genérica — só ajuda a desempatar com N sessões.
  const genericProfession =
    /^(fisio|fisioterapia|pilates|rpg|liberacao|consulta|avaliacao)$/.test(needle) ||
    needle.split(" ").length === 1;

  const scored = services
    .map((service) => {
      const name = normalizeCatalogSynonyms(service.name);
      let score = 0;
      if (name === needle) score = 100;
      else if (name.includes(needle) || needle.includes(name)) score = 80;
      else {
        const parts = needle.split(" ").filter((p) => p.length >= 3);
        const hits = parts.filter((p) => name.includes(p)).length;
        if (hits > 0) score = 40 + hits * 10;
      }
      if (
        sessionCount != null &&
        extractSessionCountFromServiceName(service.name) === sessionCount
      ) {
        score += 50;
      }
      if (genericProfession && score < 90) {
        score = Math.min(score, 35);
      }
      return { service, score };
    })
    .filter((row) => row.score >= 40)
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  if (!top) return null;
  const second = scored[1];
  if (second && second.score === top.score) return null;
  return top.service;
}

export type EnrichedEvolutionServiceSuggestion = EvolutionServiceSuggestion & {
  purchaseType: "SINGLE" | "PACKAGE";
  sessionCount: number;
  thisVisitIsPlanSession: boolean;
  /** Prefill + checkbox ligados por defeito quando o áudio afirma contratação. */
  autoAcceptRecommended: boolean;
  catalogMissing: boolean;
  commercialEvidence?: string;
  commercialCarePlan?: CommercialCarePlan;
};

/**
 * Cruza catálogo + sinal comercial (LLM e/ou heurística textual).
 */
export function buildEnrichedFinancialServiceSuggestion(
  text: string,
  services: Array<{ id: string; name: string; defaultPriceCents: number }>,
  commercialFromLlm?: CommercialCarePlan,
): EnrichedEvolutionServiceSuggestion | null {
  const fromText = detectCommercialCarePlanFromText(text);
  const commercial = mergeCommercialCarePlans(commercialFromLlm, fromText);

  const wantsPackage =
    commercial?.purchaseType === "PACKAGE" ||
    (commercial?.sessionCount != null && commercial.sessionCount >= 2) ||
    commercial?.contracted === true;

  const sessionCount =
    commercial?.sessionCount && commercial.sessionCount >= 2
      ? commercial.sessionCount
      : wantsPackage
        ? 8
        : 1;

  /** Ordem: nome literal no texto → N sessões no nome do catálogo → hint com sinónimos. */
  const catalogHit =
    detectEvolutionServiceSuggestion(text, services) ??
    (() => {
      if (wantsPackage && sessionCount >= 2) {
        const bySessions = matchServiceBySessionCount(sessionCount, services);
        if (bySessions) {
          return {
            serviceId: bySessions.id,
            serviceName: bySessions.name,
            defaultPriceCents: bySessions.defaultPriceCents,
            confidence: "CATALOG_TERM_EXACT" as const,
          };
        }
      }
      const byHint = matchServiceByHint(
        commercial?.serviceNameHint,
        services,
        wantsPackage ? sessionCount : undefined,
      );
      if (!byHint) return null;
      return {
        serviceId: byHint.id,
        serviceName: byHint.name,
        defaultPriceCents: byHint.defaultPriceCents,
        confidence: "CATALOG_TERM_EXACT" as const,
      };
    })();

  const purchaseType: "SINGLE" | "PACKAGE" = wantsPackage ? "PACKAGE" : "SINGLE";
  const thisVisitIsPlanSession = Boolean(
    commercial?.thisVisitIsPlanSession || (wantsPackage && commercial?.contracted),
  );
  const autoAcceptRecommended = Boolean(
    commercial?.contracted || (wantsPackage && catalogHit),
  );

  if (!catalogHit) {
    if (!commercial?.contracted && !wantsPackage && !thisVisitIsPlanSession) {
      return null;
    }
    return {
      serviceId: "",
      serviceName: commercial?.serviceNameHint?.trim() || "Serviço do plano (sem match no catálogo)",
      defaultPriceCents: 0,
      confidence: "CATALOG_TERM_EXACT",
      purchaseType,
      sessionCount,
      thisVisitIsPlanSession,
      autoAcceptRecommended: false,
      catalogMissing: true,
      commercialEvidence: commercial?.evidence,
      commercialCarePlan: commercial,
    };
  }

  if (!commercial && !catalogHit) return null;

  return {
    ...catalogHit,
    purchaseType,
    sessionCount: purchaseType === "PACKAGE" ? sessionCount : 1,
    thisVisitIsPlanSession,
    autoAcceptRecommended,
    catalogMissing: false,
    commercialEvidence: commercial?.evidence,
    commercialCarePlan: commercial,
  };
}

export function commercialPlanReminderStorageKey(patientId: string): string {
  return `${PLAN_REMINDER_STORAGE_PREFIX}${patientId}`;
}

export function saveCommercialPlanReminder(
  patientId: string,
  payload: Omit<CommercialPlanReminderPayload, "createdAt">,
): void {
  if (typeof window === "undefined" || !patientId) return;
  try {
    const body: CommercialPlanReminderPayload = {
      ...payload,
      createdAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      commercialPlanReminderStorageKey(patientId),
      JSON.stringify(body),
    );
  } catch {
    /* ignore quota / private mode */
  }
}

export function readCommercialPlanReminder(
  patientId: string,
): CommercialPlanReminderPayload | null {
  if (typeof window === "undefined" || !patientId) return null;
  try {
    const raw = window.localStorage.getItem(commercialPlanReminderStorageKey(patientId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CommercialPlanReminderPayload;
    if (!parsed?.createdAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function dismissCommercialPlanReminder(patientId: string): void {
  if (typeof window === "undefined" || !patientId) return;
  try {
    window.localStorage.removeItem(commercialPlanReminderStorageKey(patientId));
  } catch {
    /* ignore */
  }
}
