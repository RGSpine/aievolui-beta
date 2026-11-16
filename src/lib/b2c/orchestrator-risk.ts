/**
 * Classificador R0/R1/R2 do Orquestrador B2C (Fase A — só regras, zero LLM).
 * Fonte: docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md
 *
 * Pacotes R2 modulares (geral + obstétrico + pediátrico) — resposta fixa, sem vitrine.
 */

import type { CareLifeStage } from "@/lib/b2c/care-context";

export type B2cRiskLevel = "R0" | "R1" | "R2";

export type B2cOrchestratorIntent =
  | "emergency"
  | "tasks"
  | "schedule"
  | "vitrine"
  | "product_faq"
  | "clinical"
  | "general_ops";

export type B2cEmergencyPackage = "general" | "obstetric" | "pediatric";

export type B2cOrchestratorDecision = {
  risk: B2cRiskLevel;
  intent: B2cOrchestratorIntent;
  /** Incluir catálogo da vitrine no manager / prompt. */
  wantsProfessional: boolean;
  /** Pode resolver com Prisma (tarefas / retornos). */
  wantsTasksOrSchedule: boolean;
  /** FAQ de produto canônico (sem PHI). */
  wantsProductFaq: boolean;
  /** Pacote R2 que disparou (só quando risk=R2). */
  emergencyPackage?: B2cEmergencyPackage;
};

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const GENERAL_EMERGENCY_PATTERNS: RegExp[] = [
  /\bfalta de ar\b/,
  /\bdificuldade para respirar\b/,
  /\bdor no peito\b/,
  /\bdor toracica\b/,
  /\bsangramento (intenso|muito|abundante)\b/,
  /\bdesmaiei\b/,
  /\bdesmaiando\b/,
  /\bconvulsao\b/,
  /\bnao consigo mexer\b/,
  /\bparalisi[sa]\b/,
  /\bsuicid/,
  /\bme matar\b/,
  /\bemergencia\b/,
  /\bpronto[- ]?socorro\b/,
  /\bambulancia\b/,
];

/** Gestação / puerpério — texto fixo, sem LLM. */
const OBSTETRIC_EMERGENCY_PATTERNS: RegExp[] = [
  /\bsangramento (na |de )?gestacao\b/,
  /\bsangramento (na |de )?gravidez\b/,
  /\bperdeu (muito )?sangue (na |na )?gravidez\b/,
  /\bdiminui(cao|ção)? (dos |de )?movimentos? (fetais|do bebe|do bebê)\b/,
  /\bbebe (nao|não) (esta|está) (mais )?mexendo\b/,
  /\bbebe parado de mexer\b/,
  /\bdor (de )?(cabeca|cabeça) (forte|intensa).{0,40}(visao|visão|fosfen)/,
  /\bcefaleia (forte|intensa).{0,40}(visao|visão)\b/,
  /\btrabalho de parto (precoce|prematuro)\b/,
  /\bbolsa (rompeu|estourou|rompida)\b/,
  /\bcontracoes? (fortes|seguidas|a cada)\b/,
  /\bpressao (muito )?alta (na |na )?gravidez\b/,
  /\beclampsia\b/,
  /\bpre[- ]?eclampsia\b/,
];

/** Lactente / criança — texto fixo, sem LLM. */
const PEDIATRIC_EMERGENCY_PATTERNS: RegExp[] = [
  /\b(bebe|bebê|recem[- ]nascido|rn)\b.{0,40}\b(ciano|roxo|azulado)\b/,
  /\b(ciano|roxo|azulado)\b.{0,40}\b(bebe|bebê|crianca|criança)\b/,
  /\b(bebe|bebê).{0,40}\b(nao|não) (consegue )?mamar\b/,
  /\b(bebe|bebê).{0,40}\b(mole|letarg|nao reage|não reage)\b/,
  /\b(bebe|bebê|crianca|criança).{0,40}\bconvulsa/,
  /\bdesidrat(acao|ação) (grave|severa)\b/,
  /\b(bebe|bebê).{0,40}\b(sem chorar|nao chora|não chora)\b/,
  /\bfontane(la|la) (abaulad|tens)/,
  /\b(crianca|criança|bebe|bebê).{0,40}\bfalta de ar\b/,
];

const PRODUCT_FAQ_PATTERNS: RegExp[] = [
  /\bcomo (funciona|usar|abrir) (o )?(mapa|assessor|chat)\b/,
  /\bo que (e|é) o mapa de saude\b/,
  /\b(lgpd|privacidade|meus dados)\b/,
  /\bsubstitui (uma )?consulta\b/,
  /\bnao substitui consulta\b/,
  /\bcomo (envio|mandar|anexar) (um )?exame\b/,
  /\bcomo (gravo|gravar) (a )?consulta\b/,
];

const TASK_PATTERNS: RegExp[] = [
  /\btarefa/,
  /\bpendente/,
  /\blembrete/,
  /\bmedicacao\b/,
  /\bremedio\b/,
  /\bcomprimido/,
  /\bhorario do remedio\b/,
  /\bexame (marcado|pendente|agendado)\b/,
  /\bretorno\b/,
  /\bproxima consulta\b/,
  /\bproximo (exame|retorno|horario)\b/,
  /\bquando (e|é|tenho|sera|será) (meu |o )?(retorno|exame|consulta)\b/,
  /\bo que (tenho|preciso) (fazer|tomar)\b/,
  /\bvacina/,
  /\bmarco (de )?desenvolvimento\b/,
  /\b(proxim[ao]|quando).{0,20}(vacina|marco|marco de desenvolvimento)\b/,
  /\bcronograma\b/,
  /\bpr[eé][-\s]?natal\b/,
  /\bquando (e|é|sera|será|tenho).{0,20}(vacina|marco)\b/,
];

const SCHEDULE_VITRINE_PATTERNS: RegExp[] = [
  /\bvitrine\b/,
  /\bprofissional(es)?\b/,
  /\bespecialista\b/,
  /\bmarcar (consulta|horario|retorno)\b/,
  /\bagendar\b/,
  /\bhorario disponivel\b/,
  /\breservar\b/,
  /\bdesconto\b/,
  /\byield\b/,
  /\bquem (me )?(atende|indicar|recomendar)\b/,
  /\bindica(r|cao|coes)? (um |uma )?(medico|fisio|nutri|psicologo)\b/,
  /\b(fisioterapeuta|nutricionista|psicologo|medico|dentista)\b/,
];

const CLINICAL_PATTERNS: RegExp[] = [
  /\bdor\b/,
  /\bsintoma/,
  /\blaudo\b/,
  /\bexame\b/,
  /\bdiagnostico\b/,
  /\bresultado/,
  /\binflam/,
  /\bfebre\b/,
  /\bnause/,
  /\btontura\b/,
  /\binsonia\b/,
  /\bansiedade\b/,
  /\bdepressao\b/,
  /\bpressao\b/,
  /\bglicemia\b/,
  /\bcolesterol\b/,
  /\btratamento\b/,
  /\befeito (colateral|adverso)\b/,
  /\be normal\b/,
  /\be perigoso\b/,
  /\bo que significa\b/,
  /\bminha (consulta|evolucao|evolução)\b/,
  /\bresumo (da |do )?(consulta|exame|laudo)\b/,
];

function matchAny(patterns: RegExp[], text: string): boolean {
  return patterns.some((p) => p.test(text));
}

/**
 * Ordem: obstétrico → pediátrico → geral (mais específico primeiro).
 * lifeStage só prioriza a ordem dos pacotes; o texto sempre é checado.
 */
export function detectEmergencyPackage(
  normalizedText: string,
  lifeStage?: CareLifeStage | null,
): B2cEmergencyPackage | null {
  const preferObstetric =
    lifeStage === "pregnancy" || lifeStage === "postpartum";
  const preferPediatric =
    lifeStage === "infant" || lifeStage === "child";

  const obstetric = matchAny(OBSTETRIC_EMERGENCY_PATTERNS, normalizedText);
  const pediatric = matchAny(PEDIATRIC_EMERGENCY_PATTERNS, normalizedText);
  const general = matchAny(GENERAL_EMERGENCY_PATTERNS, normalizedText);

  if (preferObstetric && obstetric) return "obstetric";
  if (preferPediatric && pediatric) return "pediatric";
  if (obstetric) return "obstetric";
  if (pediatric) return "pediatric";
  if (general) return "general";
  return null;
}

/** Texto fixo de emergência — sem LLM, sem vitrine. */
export const B2C_EMERGENCY_CANONICAL_REPLY =
  "Pelos sinais que você descreveu, isto pode ser urgente. Procure imediatamente um pronto-socorro ou ligue para o serviço de emergência da sua região (SAMU 192). Este assistente não substitui atendimento médico de emergência.";

export const B2C_EMERGENCY_OBSTETRIC_REPLY =
  "Pelos sinais que você descreveu na gestação ou no puerpério, isto pode ser urgente. Procure imediatamente o pronto-socorro / emergência obstétrica ou ligue 192 (SAMU). Este assistente não substitui atendimento médico de emergência.";

export const B2C_EMERGENCY_PEDIATRIC_REPLY =
  "Pelos sinais que você descreveu na criança ou no bebê, isto pode ser urgente. Procure imediatamente um pronto-socorro pediátrico ou ligue 192 (SAMU). Este assistente não substitui atendimento médico de emergência.";

export function emergencyReplyForPackage(
  pkg: B2cEmergencyPackage | null | undefined,
): string {
  if (pkg === "obstetric") return B2C_EMERGENCY_OBSTETRIC_REPLY;
  if (pkg === "pediatric") return B2C_EMERGENCY_PEDIATRIC_REPLY;
  return B2C_EMERGENCY_CANONICAL_REPLY;
}

export type ClassifyB2cRiskOptions = {
  lifeStage?: CareLifeStage | null;
};

/**
 * Classifica a entrada do paciente B2C para o orquestrador.
 * Empate clínico vs operacional → R1 (segurança).
 */
export function classifyB2cOrchestratorRisk(
  userText: string,
  options?: ClassifyB2cRiskOptions,
): B2cOrchestratorDecision {
  const n = normalize(userText);
  if (!n) {
    return {
      risk: "R0",
      intent: "general_ops",
      wantsProfessional: false,
      wantsTasksOrSchedule: false,
      wantsProductFaq: false,
    };
  }

  const emergencyPackage = detectEmergencyPackage(n, options?.lifeStage);
  if (emergencyPackage) {
    return {
      risk: "R2",
      intent: "emergency",
      wantsProfessional: false,
      wantsTasksOrSchedule: false,
      wantsProductFaq: false,
      emergencyPackage,
    };
  }

  const wantsProductFaq = PRODUCT_FAQ_PATTERNS.some((p) => p.test(n));
  const wantsTasksOrSchedule = TASK_PATTERNS.some((p) => p.test(n));
  const wantsProfessional = SCHEDULE_VITRINE_PATTERNS.some((p) => p.test(n));
  const clinical = CLINICAL_PATTERNS.some((p) => p.test(n));

  const examIsScheduleOnly =
    /\b(proximo|proxima|quando|marcado|pendente|agendado|retorno)\b/.test(n) &&
    /\bexame\b/.test(n) &&
    !/\b(resultado|laudo|significa|alterad)\b/.test(n);

  if (clinical && !examIsScheduleOnly && !wantsProductFaq) {
    return {
      risk: "R1",
      intent: "clinical",
      wantsProfessional: wantsProfessional || /\bindic/.test(n),
      wantsTasksOrSchedule,
      wantsProductFaq: false,
    };
  }

  if (wantsProductFaq) {
    return {
      risk: "R0",
      intent: "product_faq",
      wantsProfessional: false,
      wantsTasksOrSchedule: false,
      wantsProductFaq: true,
    };
  }

  if (wantsTasksOrSchedule && !wantsProfessional) {
    return {
      risk: "R0",
      intent: "tasks",
      wantsProfessional: false,
      wantsTasksOrSchedule: true,
      wantsProductFaq: false,
    };
  }

  if (wantsProfessional && !clinical) {
    return {
      risk: "R0",
      intent: "vitrine",
      wantsProfessional: true,
      wantsTasksOrSchedule: wantsTasksOrSchedule,
      wantsProductFaq: false,
    };
  }

  if (wantsTasksOrSchedule || wantsProfessional) {
    return {
      risk: "R0",
      intent: wantsProfessional ? "vitrine" : "schedule",
      wantsProfessional,
      wantsTasksOrSchedule,
      wantsProductFaq: false,
    };
  }

  return {
    risk: "R1",
    intent: "clinical",
    wantsProfessional: false,
    wantsTasksOrSchedule: false,
    wantsProductFaq: false,
  };
}
