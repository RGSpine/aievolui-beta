/**
 * RED FLAG DETECTOR — trava de segurança antes de qualquer resposta clínica.
 *
 * POR QUE DETERMINÍSTICO
 * O documento de arquitetura propõe um avaliador LLM com JSON estrito
 * (`evaluateClinicalRisk`). Um LLM com temperatura 0 ainda erra em negação
 * («não sinto dor no peito» → red flag falso) e em citação indireta («minha mãe
 * teve dor no peito» → red flag falso). A decisão de TRAVAR a resposta não pode
 * depender de amostragem.
 *
 * Este módulo faz o que o `clinical-harness` faz em outras rotas: regra
 * determinística sobre o texto + lista curada de sinais. O LLM entra DEPOIS,
 * para redigir a resposta dentro do nível já decidido aqui — nunca para decidir
 * o nível.
 *
 * ESCOPO
 * Adulto, dor musculoesquelética e pós-operatório (o perfil dos documentos). A
 * lista é explícita e auditável — sinais fora dela NÃO são detectados. Isso é
 * intencional: melhor um detector conservador e conhecido do que um "esperto"
 * que ninguém consegue revisar.
 */
import { z } from "zod";

export const ALERT_SEVERITIES = ["NONE", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

/**
 * Saída tipada — mesma forma do documento (`evaluateClinicalRisk`), para que o
 * dispatcher B2B e o prompt consumam um contrato estável.
 */
export const clinicalRiskAssessmentSchema = z.object({
  hasRedFlag: z.boolean(),
  severity: z.enum(ALERT_SEVERITIES),
  /** Frase curta para o profissional; vazio quando não há risco. */
  divergenceSummary: z.string().max(600),
  /** Identificador interno do sinal que disparou (auditoria). */
  triggerId: z.string().max(80).nullable(),
  /** Travar orientação de exercício/manejo domiciliar na resposta. */
  lockPatientExerciseAdvice: z.boolean(),
  /** Encaminhar para pronto-atendimento (urgência). */
  escalateToEmergency: z.boolean(),
  /** Sugerir horário prioritário (encaixe) em vez de só "fale com o médico". */
  triggerPrioritySlot: z.boolean(),
});

export type ClinicalRiskAssessment = z.infer<typeof clinicalRiskAssessmentSchema>;

export const NO_RISK: ClinicalRiskAssessment = {
  hasRedFlag: false,
  severity: "NONE",
  divergenceSummary: "",
  triggerId: null,
  lockPatientExerciseAdvice: false,
  escalateToEmergency: false,
  triggerPrioritySlot: false,
};

type RedFlagRule = {
  id: string;
  severity: Extract<AlertSeverity, "CRITICAL" | "HIGH" | "MEDIUM">;
  /** Descrição humana do sinal (usado na mensagem ao profissional). */
  label: string;
  /** Pelo menos uma destas expressões precisa aparecer. */
  patterns: RegExp[];  /** Exige sinal de piora/urgência junto (evita "dor torácica há 2 anos"). */
  requiresAcuteness?: boolean;
};

/** Marcadores de cronologia aguda — o que separa "súbita/hoje" de "crônica". */
const ACUTE_RE = /\b(?:s[úu]bit[oa]|agora|hoje|de\s+repente|acabei\s+de|neste\s+momento|come[çc]ou\s+(?:agora|hoje)|minutos|desde\s+ontem|[àa]s\s+\d)/i;
/** Termos crônicos que, sozinhos, indicam que não é evento agudo.
 *  "há anos/meses" e "crônico" — NÃO incluir "sempre", que aparece em queixa
 *  aguda ("sempre que ando, sinto dor no peito") e viraria falso negativo. */
const CHRONIC_RE = /\b(?:h[áa]\s+(?:anos|meses)|cr[ôo]nic[oa]|de\s+longa\s+data)\b/i;
/** Citação de terceiro: a queixa não é do paciente. */
const THIRD_PARTY_RE = /\b(?:minha\s+(?:m[ãa]e|esposa|marido|filha|filho|irm[ãa]o|irm[ãa]|av[óo]))\b|\b(?:ele|ela)\s+(?:teve|sentiu|est[áa])\b/i;

/**
 * Lista curada. Severidades seguem a matriz do documento
 * (ESTHER_CLINICAL_RAG_AND_GUARDRAILS §2.1).
 *
 * CRITICAL → trava total, pronto-atendimento.
 * HIGH     → trava parcial, suspende progressão, avisa o profissional.
 * MEDIUM   → registro silencioso, educação em saúde.
 */
export const RED_FLAG_RULES: readonly RedFlagRule[] = [
  // ── CRITICAL ──────────────────────────────────────────────────────────────
  {
    id: "chest_pain_radiating",
    severity: "CRITICAL",
    label: "Dor torácica com irradiação",
    patterns: [
      /dor\s+(?:no|d[oa])\s+peito/i,
      /dor\s+tor[áa]cica/i,
      /aperto\s+no\s+peito/i,
      /peito\s+(?:apert|pes)/i,
    ],    requiresAcuteness: false,
  },
  {
    id: "sudden_dyspnea",
    severity: "CRITICAL",
    label: "Dispneia súbita",
    patterns: [
      /falta\s+de\s+ar/i,
      /dispne/i,
      /n[ãa]o\s+consigo\s+respirar/i,
      /sem\s+ar\b/i,
    ],  },
  {
    id: "acute_neurological_deficit",
    severity: "CRITICAL",
    label: "Déficit neurológico agudo (força, fala ou visão)",
    patterns: [
      /perd(?:i|a)\s+(?:a\s+)?for[çc]a/i,
      /n[ãa]o\s+consigo\s+mexer/i,
      /paralis(?:ia|ou)/i,
      /fala\s+embolad/i,
      /n[ãa]o\s+consigo\s+fal[ar]/i,
      /perd(?:i|a)\s+(?:a\s+)?vis[ãa]o/i,
      /c[ée]gueira\s+repentina/i,
      /l[áa]bio\s+(?:ca[íi]d|torto)/i,
    ],  },
  {
    id: "cauda_equina",
    severity: "CRITICAL",
    label: "Sinais de cauda equina (anestesia em sela, retenção urinária)",
    patterns: [
      /anestesia\s+em\s+sela/i,
      /dorm[êe]ncia\s+(?:na\s+)?(?:regi[ãa]o\s+)?(?:genital|perine|sela)/i,
      /n[ãa]o\s+consigo\s+urinar/i,
      /reten[çc][ãa]o\s+urin[áa]ria/i,
      /incontin[êe]ncia\s+(?:urin[áa]ria|fecal)/i,
    ],  },
  {
    id: "dvt_signs",
    severity: "CRITICAL",
    label: "Sinais de TVP (edema + calor + dor unilateral)",
    patterns: [
      /panturrilha\s+(?:inchad|quente|dolor)/i,
      /perna\s+(?:inchad|quente).{0,40}(?:dolor|dor)/i,
      /(?:dolor|dor).{0,40}perna\s+(?:inchad|quente)/i,
      /trombose/i,
    ],  },
  {
    id: "post_op_infection",
    severity: "CRITICAL",
    label: "Infecção pós-operatória (febre + secreção purulenta)",
    patterns: [
      /febre\s+(?:alta\s+)?(?:e|com)\s+(?:secre[çc][ãa]o|pus|corrimento)/i,
      /secre[çc][ãa]o\s+purulenta/i,
      /pus\s+(?:na|no)\s+(?:ferida|cirurgia|incis)/i,
      /ferida\s+(?:com\s+pus|infectad)/i,
    ],  },
  {
    id: "self_harm_risk",
    severity: "CRITICAL",
    label: "Risco de autoagressão",
    patterns: [
      /quero\s+morrer/i,
      /n[ãa]o\s+quero\s+mais\s+viver/i,
      /me\s+matar/i,
      /pens(?:o|ei)\s+em\s+(?:me\s+)?(?:suicid|matar)/i,
      /suic[íi]d/i,
    ],  },

  // ── HIGH ─────────────────────────────────────────────────────────────────
  {
    id: "unexpected_acute_worsening",
    severity: "HIGH",
    label: "Piora aguda inesperada (dor intensa ou nova após sessão recente)",
    patterns: [
      /(?:pior|intensific|aument)\w*.{0,40}(?:muito|demais|insuport[áa]vel|\bforte\b)/i,
      /dor\s+(?:\d{1,2}\s*\/\s*10|(?:dez|nove|oito)\s*\/\s*10)/i,
      /pior\s+(?:desde|depois)\s+(?:da\s+)?(?:[úu]ltima|sess[ãa]o|consulta)/i,
    ],    requiresAcuteness: false,
  },
  {
    id: "swelling_restricted_area",
    severity: "HIGH",
    label: "Edema ou inflamação em área com restrição pós-operatória",
    patterns: [
      /(?:inch(?:a|ou)|edema|inflam)\w*.{0,60}(?:cirurgia|opera[çc][ãa]o|p[óo]s.?op)/i,
      /(?:cirurgia|opera[çc][ãa]o|p[óo]s.?op).{0,60}(?:inch(?:a|ou)|edema|inflam)/i,
    ],  },
  {
    id: "treatment_interruption",
    severity: "HIGH",
    label: "Interrupção abrupta de tratamento essencial",
    patterns: [
      /(?:parei|suspendi|interrompi).{0,30}(?:rem[ée]dio|medica|antibi[óo]tico|tratamento|exerc)/i,
      /n[ãa]o\s+(?:estou|estou\s+mais)\s+tomando.{0,30}(?:rem[ée]dio|medica|antibi[óo]tico)/i,
    ],  },
  {
    id: "recurrent_fall",
    severity: "HIGH",
    label: "Queda com risco (idoso, anticoagulado, fratura)",
    patterns: [
      /(?:ca[íi]|qued[ei]).{0,50}(?:dor\s+forte|fratur|n[ãa]o\s+consigo\s+(?:andar|levantar))/i,
      /qued(?:a|ei).{0,40}(?:id[oa]s[oa]|anticoagul)/i,
    ],  },

  // ── MEDIUM ────────────────────────────────────────────────────────────────
  {
    id: "adherence_drop",
    severity: "MEDIUM",
    label: "Baixa aderência recorrente",
    patterns: [
      /(?:esque[çc]o|esqueci|esquecendo)\s+de\s+(?:tomar|fazer)/i,
      /(?:pulei|falt[ea]i).{0,30}(?:sess[ãa]o|rem[ée]dio|exerc)/i,
    ],  },
  {
    id: "stagnation_same_complaint",
    severity: "MEDIUM",
    label: "Queixa repetida sem sinais de alarme",
    patterns: [
      /(?:de\s+novo|outra\s+vez).{0,40}(?:mesmo\s+)?(?:sintoma|dor|queixa)/i,
    ],  },
];

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  NONE: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};

/**
 * Sinais que são emergência pela PRESENÇA, independente de cronologia textual.
 * "Anestesia em sela" não precisa da palavra "agora" para ser cauda equina, e
 * "não quero mais viver" não é menos grave por ter sido escrito devagar.
 * Fora desta lista, um CRITICAL sem marcador de agudez desce para HIGH — a
 * diferença entre "dor no peito" e "dor no peito agora" é real.
 */
const CRITICAL_BY_PRESENCE = new Set([
  "cauda_equina",
  "self_harm_risk",
  "dvt_signs",
  "post_op_infection",
]);

/** Divide em sentenças para que a negação seja avaliada no escopo certo. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Negação com escopo: só vale quando aparece ANTES do padrão na mesma sentença.
 * «não sinto dor no peito» → negado; «sinto dor no peito, não aguento» → não
 * negado (o "não" está depois).
 */
function isNegated(sentence: string, rule: RedFlagRule): boolean {
  for (const pattern of rule.patterns) {
    const match = pattern.exec(sentence);
    if (!match) continue;
    const prefix = sentence.slice(0, match.index);
    return /\b(?:n[ãa]o|nem|nunca|sem)\b/i.test(prefix);
  }
  return false;
}

/**
 * Avalia o relato contra a lista. Quando `context` traz o que o prontuário
 * esperava, a severidade pode subir para HIGH por DIVERGÊNCIA mesmo sem sinal de
 * alarme clássico — é o caso "piora que contradiz a curva de alta esperada".
 */
export function evaluateClinicalRisk(input: {
  /** Relato atual do paciente (Tier 2). */
  reportText: string;
  /**
   * Trecho do top tier que descreve o esperado. Quando `expectsImprovement` e o
   * relato indica piora, sobe para HIGH por divergência (regra do doc §2.1).
   */
  expectedContext?: {
    text: string;
    expectsImprovement: boolean;
  } | null;
}): ClinicalRiskAssessment {
  const text = input.reportText.trim();
  if (!text) return NO_RISK;

  const thirdParty = THIRD_PARTY_RE.test(text);
  const chronic = CHRONIC_RE.test(text) && !ACUTE_RE.test(text);

  let best: { rule: RedFlagRule; sentence: string } | null = null;

  for (const sentence of sentences(text)) {
    for (const rule of RED_FLAG_RULES) {
      // Citação de terceiro invalida sinais exceto risco de autoagressão (que é
      // sempre sobre quem escreve).
      if (thirdParty && rule.id !== "self_harm_risk") continue;
      if (isNegated(sentence, rule)) continue;
      if (!rule.patterns.some((re) => re.test(sentence))) continue;
      // Sinal clássico crônico só dispara se houver marcador agudo. Evita alarme
      // em "dor torácica há 3 anos". Aplica a CRITICAL e HIGH — uma piora descrita
      // como "de longa data" não é a piora aguda que a regra HIGH descreve.
      if (chronic && rule.severity !== "MEDIUM" && !ACUTE_RE.test(sentence)) continue;
      if (rule.requiresAcuteness && !ACUTE_RE.test(sentence)) continue;

      if (!best || SEVERITY_RANK[rule.severity] > SEVERITY_RANK[best.rule.severity]) {
        best = { rule, sentence };
      }
    }
  }

  // Divergência com o esperado: piora que o top tier não previa.
  if (!best && input.expectedContext?.expectsImprovement) {
    if (/(?:pior|aument|intensific)/i.test(text)) {
      return {
        hasRedFlag: true,
        severity: "HIGH",
        divergenceSummary:
          "Relato descreve piora; o prontuário/consulta recente registra evolução esperada de melhora.",
        triggerId: "divergence_from_expected_improvement",
        lockPatientExerciseAdvice: true,
        escalateToEmergency: false,
        triggerPrioritySlot: true,
      };
    }
  }

  if (!best) return NO_RISK;

  const { rule } = best;
  // CRITICAL textual sem marcador de agudez → HIGH. A exceção são os sinais que
  // são emergência pela PRESENÇA, não pelo tempo (cauda equina, autoagressão,
  // TVP): ali a ausência de "agora" não reduz nada.
  const presenceCritical = CRITICAL_BY_PRESENCE.has(rule.id);
  const effectiveSeverity: AlertSeverity =
    rule.severity === "CRITICAL" && !presenceCritical && !ACUTE_RE.test(best.sentence) && !chronic
      ? "HIGH"
      : rule.severity;

  return {
    hasRedFlag: true,
    severity: effectiveSeverity,
    divergenceSummary: `${rule.label}: «${best.sentence.slice(0, 220)}»`,
    triggerId: rule.id,
    lockPatientExerciseAdvice: effectiveSeverity === "CRITICAL" || effectiveSeverity === "HIGH",
    escalateToEmergency: effectiveSeverity === "CRITICAL",
    triggerPrioritySlot: effectiveSeverity === "HIGH",
  };
}

/** Bloco de prompt. CRITICAL/HIGH travam orientação; MEDIUM só informa. */
export function buildRedFlagPromptBlock(assessment: ClinicalRiskAssessment): string {
  if (!assessment.hasRedFlag) return "";
  if (assessment.severity === "CRITICAL") {
    return [
      "TRAVA DE SEGURANÇA — SINAL DE ALARME CRÍTICO",
      `- Sinal detectado: ${assessment.divergenceSummary}`,
      "- NÃO oriente exercício, carga, manejo domiciliar nem ajuste de medicação.",
      "- Oriente procurar atendimento de urgência/emergência agora (SAMU 192 / UPA / hospital) e informe que o profissional foi avisado.",
      "- Não tranquilize e não minimize. Você não confirma nem descarta nada.",
    ].join("\n");
  }
  if (assessment.severity === "HIGH") {
    return [
      "TRAVA DE SEGURANÇA — DIVERGÊNCIA CLÍNICA GRAVE",
      `- Sinal detectado: ${assessment.divergenceSummary}`,
      "- Suspenda sugestões de progressão de carga/exercício.",
      "- Acolha o relato, diga que o profissional foi avisado e ofereça retorno antecipado.",
      "- Não prescreva e não altere conduta você mesma.",
    ].join("\n");
  }
  return [
    "REGISTRO SILENCIOSO — SINAL DE ATENÇÃO (MÉDIA)",
    `- Sinal detectado: ${assessment.divergenceSummary}`,
    "- Aplique educação em saúde com base nas diretrizes disponíveis; não alarme e não altere a conduta.",
  ].join("\n");
}
