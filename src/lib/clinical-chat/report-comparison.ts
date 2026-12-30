/**
 * COMPARATIVO RELATO × TOP TIER — "tranquilizar ou orientar a consultar".
 *
 * PREMISSA CLÍNICA
 * Relato do paciente tem o peso mais baixo como AUTORIDADE, mas é o dado mais
 * NOVO. Ele pode trazer algo que não existia na consulta (sintoma novo, piora,
 * interrupção de medicação) ou confirmar que o esperado está acontecendo
 * (aderência, melhora esperada). São duas respostas opostas e ambas legítimas:
 *  - **tranquilizar**: o relato bate com o plano e com a evolução esperada;
 *  - **orientar a consultar** (ou urgência): o relato contradiz o plano.
 *
 * O QUE ESTE MÓDULO NÃO FAZ
 * Não decide sozinho se é emergência. Ele classifica a DIVERGÊNCIA em níveis
 * determinísticos. Quem decide severidade clínica é o `red-flag-detector`
 * (lista de sinais de alarme) e, no fim, o profissional.
 *
 * TUDO DETERMINÍSTICO, ZERO LLM
 * Mesma filosofia do `clinical-harness`: a regra que impede uma fala clínica de
 * ser mal classificada não pode depender de temperatura de modelo.
 */
import { CONFLICT_WEIGHT_TOLERANCE, SOURCE_WEIGHTS, type SourceKind } from "@/lib/clinical-chat/source-weights";

export type ReportComparisonLevel =
  /** Relato bate com o plano/evolução esperada — pode tranquilizar. */
  | "reassure"
  /** Relato sem base suficiente para comparar (nem tranquilizar nem alertar). */
  | "neutral"
  /** Relato diverge do plano — orientar a falar com o profissional. */
  | "advise_contact"
  /** Relato diverge de forma importante — orientar consulta prioritária. */
  | "advise_priority"
  /** Sinais de alarme presentes — a resposta é urgência, não comparação. */
  | "urgent";

export type ReportComparisonInput = {
  /** Texto do relato atual do paciente (já sem marcador técnico). */
  reportText: string;
  /** Expectativa clínica vinda do top tier (evolução, consulta, plano). */
  expected?: {
    /** Trecho do prontuário/consulta que descreve o esperado. */
    text: string;
    kind: Extract<SourceKind, "professional_record" | "consultation">;
    weight: number;
  } | null;
  /** Domínios estruturados do relato (hydration, pain, sleep…). */
  domains?: string[];
  /** Sinais de alarme detectados pelo red-flag detector (vazio = nenhum). */
  redFlags?: string[];
  /** Data do relato — usado para dizer "desde a consulta de …". */
  reportedAt?: Date | null;
};

export type ReportComparison = {
  level: ReportComparisonLevel;
  /** Frase pronta para o prompt (o modelo reescreve, não copia). */
  promptInstruction: string;
  /** Motivos legíveis — vão para log e auditoria, nunca para o paciente. */
  reasons: string[];
  /** Diferença de peso entre relato e top tier, quando houve comparação. */
  weightGap: number;
};

/**
 * Piora. Inclui "pior" adjetivo ("a dor está pior") além do verbo "piorou" —
 * a forma adjetiva é a mais comum em relato de paciente e antes passava batido.
 */
const WORSENING = /\b(?:pior(?:ou|a|e|ando|e[íi]|es)?|aument(?:ou|ando)|intensific(?:ou|ando)|n[ãa]o\s+(?:melhor|parou|passou)|mais\s+dor|agrav(?:ou|ando))\b/i;
/**
 * Melhora. Deliberadamente SEM "parou": "a dor não parou" contém "parou" e
 * classificaria piora como melhora. "Passou" só conta na forma afirmativa sem
 * negação imediatamente antes — resolvido pela checagem de negação abaixo.
 */
/** Melhor(es)/melhor(es) são comparativo e adjetivo, não verbo. */
const IMPROVING =
  /(?:\b(?:melhora(?:r|ou|ndo|do|r[ãa]o)|melhorou|melhorando|melhore|melhores|melhoras|melhorias|melhorar)\b|\bmelhor\b|\best[áa]\s+melhor\b|\bdiminu(?:iu|indo)\b|\best[áa]vel\b|\bsem\s+queixas\b|\bcontrolad[oa]\b|\btranquil[oa]\b)/i;

/** Negação com escopo dentro da mesma oração (mesma regra do red-flag). */
function hasNegatedMatch(text: string, pattern: RegExp): boolean {
  const match = pattern.exec(text);
  if (!match) return false;
  const prefix = text.slice(0, match.index);
  // Última oração antes do match — evita "não ando, mas a dor melhorou".
  const clause = prefix.split(/[.;,]\s*/).pop() ?? prefix;
  return /\b(?:n[ãa]o|nem|nunca|sem)\b/i.test(clause);
}
/** Termos que indicam interrupção de plano. */
const PLAN_INTERRUPTION = /\b(?:parei|suspendi|interrompi|n[ãa]o\s+(?:estou|tomei|fiz)|esqueci\s+de\s+(?:tomar|fazer)|abandonei|deixei\s+de)\b/i;
/** Negação de sintoma esperado — também é informação. */
const NEGATION = /\b(?:n[ãa]o\s+(?:sinto|tenho|senti|tive|apareceu)|nunca\s+(?:sinto|tive)|nenhum[ao]?)\b/i;

const LEVEL_RANK: Record<ReportComparisonLevel, number> = {
  neutral: 1,
  reassure: 2,
  advise_contact: 3,
  advise_priority: 4,
  urgent: 5,
};

export function maxComparisonLevel(
  a: ReportComparisonLevel,
  b: ReportComparisonLevel,
): ReportComparisonLevel {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/**
 * Classifica o comparativo. A ordem de avaliação é deliberada:
 *  1. sinal de alarme → urgente, nada mais importa;
 *  2. interrupção de plano → prioridade (é ação que o profissional precisa saber);
 *  3. piora → contato;
 *  4. melhora/negação → tranquilizar;
 *  5. nada → neutro (não inventa tranquilização sem base).
 */
export function compareReportToTopTier(
  input: ReportComparisonInput,
): ReportComparison {
  const text = input.reportText.trim();
  const reasons: string[] = [];
  const weightGap =
    input.expected != null
      ? Math.abs(SOURCE_WEIGHTS.patientReport - input.expected.weight)
      : 0;

  if ((input.redFlags?.length ?? 0) > 0) {
    return {
      level: "urgent",
      promptInstruction:
        "Há sinal de alarme no relato. Não compare, não tranquilize e não sugira manejo domiciliar: oriente procurar atendimento de urgência e informe que o profissional foi avisado.",
      reasons: [`sinais de alarme: ${input.redFlags!.join("; ")}`],
      weightGap,
    };
  }

  if (!text) {
    return {
      level: "neutral",
      promptInstruction:
        "Relato vazio ou insuficiente — não há o que comparar. Não tranquilize nem alerte só por ausência de texto.",
      reasons: ["relato vazio"],
      weightGap,
    };
  }

  if (PLAN_INTERRUPTION.test(text)) {
    reasons.push("interrupção de plano (parou/suspendeu/não fez)");
    return {
      level: "advise_priority",
      promptInstruction: `O relato indica que o paciente interrompeu ou não seguiu o plano. Retome o que foi orientado (cite a data do prontuário/consulta), explique por que importa e oriente o paciente a falar com o profissional antes de mudar conduta. Não reforce punição nem julgamento.`,
      reasons,
      weightGap,
    };
  }

  // Piora tem PRECEDÊNCIA sobre melhora: "melhorou um pouco mas a dor piorou à
  // noite" é relato de piora. E negação é checada antes das duas — "não melhorou"
  // não pode virar tranquilização.
  if (WORSENING.test(text) && !hasNegatedMatch(text, WORSENING)) {
    reasons.push("relato de piora");
    const since = input.reportedAt
      ? `desde o relato de ${input.reportedAt.toISOString().slice(0, 10)}`
      : "recentemente";
    return {
      level: "advise_contact",
      promptInstruction: `O relato descreve piora ${since}. Compare com o esperado no prontuário/consulta (cite a data e o trecho), diga que a evolução descrita difere do plano e oriente o paciente a contatar o profissional para reavaliar. Não prescreva ajuste de dose.`,
      reasons,
      weightGap,
    };
  }

  if (IMPROVING.test(text) && !hasNegatedMatch(text, IMPROVING)) {
    reasons.push("relato de melhora/estabilidade");
    return {
      level: "reassure",
      promptInstruction: `O relato é compatível com melhora ou estabilidade. Se houver prontuário/consulta que descreva o esperado, cite a data e diga que a evolução está alinhada com o plano. Tranquilize sem prometer resultado: "segue o combinado" e "continue como está, e avise se mudar".`,
      reasons,
      weightGap,
    };
  }

  if (NEGATION.test(text) && (input.domains?.length ?? 0) > 0) {
    reasons.push("negou sintoma esperado com domínio declarado");
    return {
      level: "reassure",
      promptInstruction: `O paciente nega o sintoma esperado em um domínio declarado (${input.domains!.join(", ")}). Trate como informação positiva, mas não como ausência de risco: "bom saber que não está sentindo — avise se aparecer".`,
      reasons,
      weightGap,
    };
  }

  reasons.push(
    input.expected
      ? "relato sem marcador de melhora ou piora"
      : "sem top tier para comparar",
  );
  return {
    level: "neutral",
    promptInstruction: input.expected
      ? `O relato não traz marcador explícito de melhora nem de piora. Não conclua tendência: descreva o que ele traz e, se for útil, pergunte o que mudou desde o prontuário/consulta de referência.`
      : "Sem prontuário/consulta recente para comparar. Registre o relato como relato, sem tranquilizar nem alertar sem base.",
    reasons,
    weightGap,
  };
}

/** Compara também com a evidência de alto valor, quando existir. */
export function compareReportToEvidence(input: {
  reportText: string;
  /** Peso da melhor evidência recuperada (0 se nenhuma de alto valor). */
  bestEvidenceWeight: number;
  /** Título/PMIDs da referência que fundamenta a comparação. */
  evidenceLabel?: string | null;
  /** Já detectado contra o top tier; prevalece se for mais alto. */
  topTierLevel: ReportComparisonLevel;
}): ReportComparison {
  const weightGap = Math.abs(SOURCE_WEIGHTS.patientReport - input.bestEvidenceWeight);
  if (input.bestEvidenceWeight <= 0) {
    return {
      level: input.topTierLevel,
      promptInstruction: "",
      reasons: ["sem evidência de alto valor recuperada"],
      weightGap,
    };
  }
  // Evidência nunca rebaixa um alerta do top tier: só pode elevar.
  const elevated = weightGap > CONFLICT_WEIGHT_TOLERANCE ? "advise_contact" : input.topTierLevel;
  const level = maxComparisonLevel(input.topTierLevel, elevated as ReportComparisonLevel);
  const label = input.evidenceLabel ? ` (${input.evidenceLabel})` : "";
  return {
    level,
    promptInstruction:
      level === "advise_contact" && input.topTierLevel !== "advise_contact"
        ? `Diretrizes de alto valor${label} descrevem manejo diferente do relato atual. Aponte a divergência com a referência numerada e oriente conversar com o profissional; não prescreva.`
        : `Se a diretriz${label} embasar o esperado, cite a referência numerada ao tranquilizar — evidência de alto valor é âncora, não substitui o profissional.`,
    reasons: [`peso da evidência ${input.bestEvidenceWeight.toFixed(2)}`],
    weightGap,
  };
}

/**
 * Bloco injetado no prompt. Vazio para `neutral` — não vale gastar token dizendo
 * "não compare" quando não há o que comparar.
 */
export function buildReportComparisonBlock(comparison: ReportComparison): string {
  if (comparison.level === "neutral") return "";
  const header =
    comparison.level === "urgent"
      ? "COMPARATIVO DO RELATO — AÇÃO URGENTE"
      : comparison.level === "advise_priority"
        ? "COMPARATIVO DO RELATO — PRIORIDADE"
        : comparison.level === "advise_contact"
          ? "COMPARATIVO DO RELATO — ORIENTAR CONTATO"
          : "COMPARATIVO DO RELATO — TRANQUILIZAR COM BASE";
  return `${header}\n- ${comparison.promptInstruction}`;
}
