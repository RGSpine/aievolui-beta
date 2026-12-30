/**
 * RELATO ESTRUTURADO — domínios de saúde do dia a dia.
 *
 * O relato do paciente (texto ou fala) é o lugar onde ele descreve **o que
 * aconteceu**, não o que o médico disse. Hoje ele vira um blob de texto no
 * prompt. Isso desperdiça sinal: "bebi uns 3 copos", "fezes tipo 2, escuras",
 * "dormi mal, acordei 4x" são comparáveis entre dias — desde que saiam do
 * texto livre com um formato fixo.
 *
 * Este módulo NÃO interpreta clinicamente. Ele faz duas coisas:
 *
 *  1. `extractJournalDomains` → deriva, por regra determinística, indicadores
 *     de cada domínio a partir do texto livre (ou do texto já estruturado).
 *  2. `formatJournalDomainsForPrompt` → bloco legível, com origem e data, para
 *     o tier T5 do Ester e para o assistente do paciente.
 *
 * REGRA DE OURO: nunca inventar medida. Se o paciente disse "bebi água",
 * `water` fica com `mentions`, sem `ml`. Ausência de dado ≠ dado zero.
 *
 * Medidas estruturadas (ml, horas, Bristol) vêm do formulário de relato —
 * serão incorporadas ao `structured` do `HealthJournalEntry` (Fase 2b). Até
 * lá, a extração lê texto livre e marca `confidence: "reported"`.
 */
import { sanitizeText } from "@/lib/sanitize";
import {
  BRISTOL_TYPES,
  STOOL_COLORS,
  URINE_COLORS,
  WATER_CUP_ML,
} from "@/lib/b2c/daily-health-display";

/** Domínios que o paciente acompanha no dia a dia. */
export const JOURNAL_DOMAINS = [
  "hydration",
  "nutrition",
  "urine",
  "stool",
  "sleep",
  "pain",
  "medication",
  "mood",
] as const;

export type JournalDomain = (typeof JOURNAL_DOMAINS)[number];

export const JOURNAL_DOMAIN_LABEL: Record<JournalDomain, string> = {
  hydration: "Ingestão hídrica",
  nutrition: "Alimentação",
  urine: "Urina",
  stool: "Fezes (Bristol / cor)",
  sleep: "Sono",
  pain: "Dor",
  medication: "Medicação tomada",
  mood: "Humor / disposição",
};

/**
 * Medida estruturada declarada pelo paciente. `null` = não declarada (≠ zero).
 * `reported` = o paciente afirmou; `estimated` = derivado do texto por regra.
 */
export type DomainMeasure = {
  value: number | null;
  unit: string | null;
  confidence: "reported" | "estimated";
};

export type JournalDomainExtract = {
  domain: JournalDomain;
  /** O assunto foi mencionado? (mesmo sem medida) */
  mentions: boolean;
  measures: {
    waterMl?: DomainMeasure;
    cups?: DomainMeasure;
    urineColor?: string | null;
    bristolType?: number | null;
    stoolColor?: string | null;
    sleepMinutes?: number | null;
    sleepQuality?: number | null;
    /** Manhã/vespertino/noturno — refeição citada. */
    meals?: string[];
    /** Termos alimentares citados, sem deduzir calorias. */
    foods?: string[];
    painScore?: number | null;
    painSite?: string | null;
    medications?: string[];
    moodNote?: string | null;
  };
  /** Trechos literais que embasaram a extração (auditoria do profissional). */
  quotes: string[];
};

export type JournalStructuredSummary = {
  domains: JournalDomainExtract[];
  /** Domínios que o paciente mencionou em algum dia da janela. */
  mentioned: JournalDomain[];
  /** Domínios silenciosos na janela — NÃO são falha; são "sem relato". */
  silent: JournalDomain[];
};

const CUP_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
};

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function toNumber(token: string): number | null {
  const cleaned = token.replace(",", ".").trim();
  const direct = Number(cleaned);
  if (Number.isFinite(direct)) return direct;
  const word = CUP_WORDS[fold(cleaned)];
  return typeof word === "number" ? word : null;
}

/** Frase que contém o match, para citação ao profissional. */
function sentenceAround(text: string, index: number): string {
  const start = Math.max(
    0,
    Math.max(text.lastIndexOf(".", index), text.lastIndexOf("\n", index)) + 1,
  );
  const nextDot = text.indexOf(".", index);
  const nextBreak = text.indexOf("\n", index);
  const ends = [nextDot, nextBreak].filter((n) => n > 0);
  const end = ends.length > 0 ? Math.min(...ends) : text.length;
  return text.slice(start, end).trim().slice(0, 240);
}

function collectQuotes(
  text: string,
  re: RegExp,
  limit = 2,
): { quotes: string[]; firstIndex: number | null } {
  const quotes: string[] = [];
  let firstIndex: number | null = null;
  const global = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  let match = global.exec(text);
  while (match && quotes.length < limit) {
    if (firstIndex === null) firstIndex = match.index;
    const sentence = sentenceAround(text, match.index);
    if (sentence && !quotes.includes(sentence)) quotes.push(sentence);
    match = global.exec(text);
  }
  return { quotes, firstIndex };
}

// ── Hydration ────────────────────────────────────────────────────────────────
const WATER_ML_RE = /(\d{2,4})\s*(?:ml|m\s?l|mililitros?)\b/;
const WATER_LITERS_RE = /(\d+(?:[.,]\d+)?)\s*(?:l|litros?)\b/;
const WATER_CUPS_RE = /\b(\d{1,2}|um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:copos?|x[ií]caras?)\b/;
const WATER_GENERIC_RE = /\b(?:bebi|tomar|tomando|hidrat\w*|agua|água)\b/;

function extractHydration(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, WATER_GENERIC_RE);
  const measures: JournalDomainExtract["measures"] = {};

  const ml = WATER_ML_RE.exec(folded);
  if (ml) {
    const value = toNumber(ml[1]!);
    if (value && value > 0 && value <= 8000) {
      measures.waterMl = { value, unit: "ml", confidence: "reported" };
    }
  }
  const liters = WATER_LITERS_RE.exec(folded);
  if (!measures.waterMl && liters) {
    const value = toNumber(liters[1]!);
    if (value && value > 0 && value <= 8) {
      measures.waterMl = {
        value: Math.round(value * 1000),
        unit: "ml",
        confidence: "reported",
      };
    }
  }
  const cups = WATER_CUPS_RE.exec(folded);
  if (!measures.waterMl && cups) {
    const value = toNumber(cups[1]!);
    if (value && value > 0 && value <= 16) {
      measures.cups = { value, unit: "copos", confidence: "reported" };
      measures.waterMl = {
        value: value * WATER_CUP_ML,
        unit: "ml",
        confidence: "estimated",
      };
    }
  }

  const mentions = Boolean(
    measures.waterMl ?? measures.cups ?? WATER_GENERIC_RE.test(folded),
  );
  return { domain: "hydration", mentions, measures, quotes };
}

// ── Nutrition ────────────────────────────────────────────────────────────────
const MEAL_WORDS: Array<{ id: string; re: RegExp }> = [
  { id: "café da manhã", re: /\bcafe da manha\b|\bcafé da manhã\b|\bdesjejum\b/ },
  { id: "almoço", re: /\balmoc\w*/ },
  { id: "jantar", re: /\bjant\w*/ },
  { id: "lanche", re: /\blanche\w*/ },
  { id: "ceia", re: /\bceia\b/ },
];
const NUTRITION_GENERIC_RE =
  /\b(?:comi|comer|almocei|jantei|lanchei|cafe|café|refeic\w*|refeiç\w*|dieta|alimenta\w*|fome|apetite|arro[zs]|feij[aã]o|p[aã]o|carne|frango|peixe|salada|fruta|verdura|legume|doce|a[cç][uú]car|fritura|ultraprocessad\w*)\b/;

function extractNutrition(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, NUTRITION_GENERIC_RE);
  const meals = MEAL_WORDS.filter((meal) => meal.re.test(folded)).map(
    (meal) => meal.id,
  );
  const mentions = meals.length > 0 || NUTRITION_GENERIC_RE.test(folded);
  return {
    domain: "nutrition",
    mentions,
    measures: meals.length > 0 ? { meals } : {},
    quotes,
  };
}

// ── Urine ────────────────────────────────────────────────────────────────────
const URINE_GENERIC_RE = /\b(?:urina\w*|xixi|mijar|mijei|urinando)\b/;
const URINE_COLOR_HINTS: Array<{ id: string; re: RegExp }> = [
  { id: "pale", re: /\b(?:bem clara|muito clara|transparente|incolor|clarinha)\b/ },
  {
    id: "amber",
    re: /\b(?:ambar|âmbar|cor de ambar|cor de âmbar)\b|\bmuito escura\b|\bescurona\b/,
  },
  { id: "dark", re: /\b(?:escura|amarela escura|amarelo escuro|forte)\b/ },
  { id: "yellow", re: /\b(?:amarela|amarelo)\b/ },
];

function extractUrine(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, URINE_GENERIC_RE);
  const mentions = URINE_GENERIC_RE.test(folded);
  let urineColor: string | null = null;
  if (mentions) {
    for (const hint of URINE_COLOR_HINTS) {
      if (hint.re.test(folded)) {
        urineColor = hint.id;
        break;
      }
    }
  }
  return {
    domain: "urine",
    mentions,
    measures: urineColor ? { urineColor } : {},
    quotes,
  };
}

// ── Stool ────────────────────────────────────────────────────────────────────
const STOOL_GENERIC_RE = /\b(?:fezes|fez|evacua\w*|evacuei|coc[oô]|intestino preso|diarreia|prisao de ventre|prisão de ventre|firme|pastosa|l[ií]quida)\b/;
const BRISTOL_HINT_RE = /\bbristol\s*([1-7])\b/;
const BRISTOL_WORD_HINTS: Array<{ type: number; re: RegExp }> = [
  { type: 1, re: /\b(?:dura|bolinhas|separada|separadas|pedrinhas)\b/ },
  { type: 2, re: /\bgrumosa\b|\bembolotada\b/ },
  { type: 3, re: /\brachadura\w*\b|\bcrackeada\b/ },
  { type: 4, re: /\blisa\b|\bmacia\b|\bnormal\b/ },
  { type: 5, re: /\bpeda[cç]os moles\b|\bmole\b/ },
  { type: 6, re: /\bpastosa\b|\bbranda\b/ },
  { type: 7, re: /\bl[ií]quida\b|\baguada\b/ },
];

function extractStool(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, STOOL_GENERIC_RE);
  const mentions = STOOL_GENERIC_RE.test(folded);
  const measures: JournalDomainExtract["measures"] = {};

  if (mentions) {
    const bristol = BRISTOL_HINT_RE.exec(folded);
    if (bristol) {
      measures.bristolType = Number(bristol[1]);
    } else {
      for (const hint of BRISTOL_WORD_HINTS) {
        if (hint.re.test(folded)) {
          measures.bristolType = hint.type;
          break;
        }
      }
    }
    for (const color of STOOL_COLORS) {
      const label = fold(color.label);
      if (folded.includes(label)) {
        measures.stoolColor = color.id;
        break;
      }
      if (folded.includes(color.id)) {
        measures.stoolColor = color.id;
        break;
      }
    }
    if (!measures.stoolColor) {
      if (folded.includes("preta") || folded.includes("escura")) {
        measures.stoolColor = "black";
      } else if (folded.includes("vermelha") || folded.includes("sangue")) {
        measures.stoolColor = "red";
      }
    }
  }
  return {
    domain: "stool",
    mentions,
    measures:
      measures.bristolType != null || measures.stoolColor != null ? measures : {},
    quotes,
  };
}

// ── Sleep ────────────────────────────────────────────────────────────────────
const SLEEP_GENERIC_RE = /\b(?:dormi|dormindo|sono|acordei|insonia|ins[oô]nia|acordar|madrugada|cochilo|soneca)\b/;
const SLEEP_HOURS_RE = /(\d+(?:[.,]\d+)?)\s*(?:h|horas?)\b/;
const SLEEP_QUALITY_HINT: Array<{ value: number; re: RegExp }> = [
  { value: 1, re: /\bpessim\w+\b|\bterr[ií]vel\b|\bhorr[ií]vel\b/ },
  { value: 2, re: /\bruim\b|\bmal dormida?\b|\bdormi mal\b/ },
  { value: 3, re: /\bregular\b|\bmais ou menos\b|\bassim assim\b/ },
  { value: 4, re: /\bbem dormida?\b|\bdormi bem\b|\bboa\b/ },
  { value: 5, re: /\b[oó]tim[ao]\b|\bmaravilhos[ao]\b/ },
];

function extractSleep(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, SLEEP_GENERIC_RE);
  const mentions = SLEEP_GENERIC_RE.test(folded);
  const measures: JournalDomainExtract["measures"] = {};
  if (mentions) {
    const hours = SLEEP_HOURS_RE.exec(folded);
    if (hours) {
      const value = toNumber(hours[1]!);
      if (value && value > 0 && value <= 16) {
        measures.sleepMinutes = Math.round(value * 60);
      }
    }
    for (const hint of SLEEP_QUALITY_HINT) {
      if (hint.re.test(folded)) {
        measures.sleepQuality = hint.value;
        break;
      }
    }
    const awakenings = /\bacordei\s+(\d+)\s*(?:vezes|x)\b/.exec(folded);
    if (awakenings) {
      const n = toNumber(awakenings[1]!);
      if (n && n > 0) {
        measures.moodNote = `acordou ${n}x`;
      }
    }
  }
  return {
    domain: "sleep",
    mentions,
    measures,
    quotes,
  };
}

// ── Pain ─────────────────────────────────────────────────────────────────────
const PAIN_GENERIC_RE = /\b(?:dor|do[ií]|doendo|dolor\w*|queima[cç][aã]o)\b/;
const PAIN_SCORE_RE = /(?:dor|do[ií])\s*(?:de|em)?\s*(\d{1,2})\s*(?:\/\s*10|de\s*10)?/;

function extractPain(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, PAIN_GENERIC_RE);
  const mentions = PAIN_GENERIC_RE.test(folded);
  const measures: JournalDomainExtract["measures"] = {};
  if (mentions) {
    const score = PAIN_SCORE_RE.exec(folded);
    if (score) {
      const value = toNumber(score[1]!);
      if (value != null && value >= 0 && value <= 10) measures.painScore = value;
    }
  }
  return { domain: "pain", mentions, measures, quotes };
}

// ── Medication ───────────────────────────────────────────────────────────────
const MED_GENERIC_RE =
  /\b(?:tomei|tomando|medicamento\w*|rem[eé]dio\w*|comprimido\w*|c[aá]psula\w*|suplemento\w*|vitamina\w*|inje[cç][aã]o|dose)\b/;

function extractMedication(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, MED_GENERIC_RE);
  return {
    domain: "medication",
    mentions: MED_GENERIC_RE.test(folded),
    measures: {},
    quotes,
  };
}

// ── Mood ─────────────────────────────────────────────────────────────────────
const MOOD_GENERIC_RE =
  /\b(?:humor|ansios\w*|ansiedade|triste\w*|feliz|irritad\w*|disposi[cç][aã]o|desanimad\w*|estressad\w*|alegre|depress\w*)\b/;

function extractMood(text: string): JournalDomainExtract {
  const folded = fold(text);
  const { quotes } = collectQuotes(folded, MOOD_GENERIC_RE);
  return {
    domain: "mood",
    mentions: MOOD_GENERIC_RE.test(folded),
    measures: {},
    quotes,
  };
}

/**
 * Deriva os domínios a partir de um texto de relato. Determinístico, sem LLM.
 * Se `structured` já vier (fase 2b), ele tem precedência sobre o texto.
 */
export function extractJournalDomains(
  rawBody: string,
  structured?: unknown,
): JournalStructuredSummary {
  const text = sanitizeText(rawBody ?? "");
  const extracts: JournalDomainExtract[] = [
    extractHydration(text),
    extractNutrition(text),
    extractUrine(text),
    extractStool(text),
    extractSleep(text),
    extractPain(text),
    extractMedication(text),
    extractMood(text),
  ];

  // Fase 2b: medida declarada no formulário vence a heurística.
  const declared = parseDeclaredDomains(structured);
  for (const [domain, values] of Object.entries(declared)) {
    const target = extracts.find((e) => e.domain === domain);
    if (!target) continue;
    target.mentions = true;
    target.measures = { ...target.measures, ...values };
    if (domain === "hydration" && values.waterMl?.value != null) {
      target.measures.waterMl = values.waterMl;
    }
  }

  return {
    domains: extracts,
    mentioned: extracts.filter((e) => e.mentions).map((e) => e.domain),
    silent: extracts.filter((e) => !e.mentions).map((e) => e.domain),
  };
}

function parseDeclaredDomains(
  raw: unknown,
): Partial<Record<JournalDomain, JournalDomainExtract["measures"]>> {
  if (!raw || typeof raw !== "object") return {};
  const domains = (raw as { domains?: unknown }).domains;
  if (!domains || typeof domains !== "object") return {};
  const out: Partial<Record<JournalDomain, JournalDomainExtract["measures"]>> = {};
  for (const [key, value] of Object.entries(domains as Record<string, unknown>)) {
    if (!JOURNAL_DOMAINS.includes(key as JournalDomain)) continue;
    if (!value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const measures: JournalDomainExtract["measures"] = {};
    if (typeof v.waterMl === "number" && v.waterMl >= 0 && v.waterMl <= 8000) {
      measures.waterMl = { value: v.waterMl, unit: "ml", confidence: "reported" };
    }
    if (typeof v.sleepMinutes === "number" && v.sleepMinutes > 0 && v.sleepMinutes <= 16 * 60) {
      measures.sleepMinutes = Math.round(v.sleepMinutes);
    }
    if (typeof v.sleepQuality === "number" && v.sleepQuality >= 1 && v.sleepQuality <= 5) {
      measures.sleepQuality = v.sleepQuality;
    }
    if (typeof v.bristolType === "number" && v.bristolType >= 1 && v.bristolType <= 7) {
      measures.bristolType = v.bristolType;
    }
    if (typeof v.urineColor === "string" && URINE_COLORS.some((c) => c.id === v.urineColor)) {
      measures.urineColor = v.urineColor;
    }
    if (typeof v.stoolColor === "string" && STOOL_COLORS.some((c) => c.id === v.stoolColor)) {
      measures.stoolColor = v.stoolColor;
    }
    if (Array.isArray(v.meals) && v.meals.length > 0) {
      measures.meals = v.meals.filter((m): m is string => typeof m === "string").slice(0, 6);
    }
    if (Array.isArray(v.foods) && v.foods.length > 0) {
      measures.foods = v.foods.filter((m): m is string => typeof m === "string").slice(0, 12);
    }
    if (typeof v.painScore === "number" && v.painScore >= 0 && v.painScore <= 10) {
      measures.painScore = v.painScore;
    }
    if (Array.isArray(v.medications) && v.medications.length > 0) {
      measures.medications = v.medications
        .filter((m): m is string => typeof m === "string")
        .slice(0, 12);
    }
    if (Object.keys(measures).length > 0) out[key as JournalDomain] = measures;
  }
  return out;
}

function labelForColor(
  options: ReadonlyArray<{ id: string; label: string }>,
  id: string | null | undefined,
): string | null {
  if (!id) return null;
  return options.find((o) => o.id === id)?.label ?? null;
}

function bristolLabel(type: number): string {
  return BRISTOL_TYPES.find((b) => b.type === type)?.label ?? `Bristol ${type}`;
}

function describeDomain(extract: JournalDomainExtract): string | null {
  const m = extract.measures;
  const bits: string[] = [];
  if (m.waterMl?.value != null) {
    const estimated = m.waterMl.confidence === "estimated" ? " (estimado)" : "";
    bits.push(`${m.waterMl.value} ml${estimated}`);
  } else if (m.cups?.value != null) {
    bits.push(`${m.cups.value} copo(s)`);
  }
  if (m.urineColor) {
    const label = labelForColor(URINE_COLORS, m.urineColor);
    if (label) bits.push(`urina ${label.toLowerCase()}`);
  }
  if (m.bristolType != null) bits.push(bristolLabel(m.bristolType));
  if (m.stoolColor) {
    const label = labelForColor(STOOL_COLORS, m.stoolColor);
    if (label) bits.push(`cor ${label.toLowerCase()}`);
  }
  if (m.sleepMinutes != null) {
    const h = Math.floor(m.sleepMinutes / 60);
    const min = m.sleepMinutes % 60;
    bits.push(`sono ${min === 0 ? `${h}h` : `${h}h${String(min).padStart(2, "0")}`}`);
  }
  if (m.sleepQuality != null) bits.push(`qualidade ${m.sleepQuality}/5`);
  if (m.meals?.length) bits.push(`refeições: ${m.meals.join(", ")}`);
  if (m.foods?.length) bits.push(`alimentos: ${m.foods.slice(0, 6).join(", ")}`);
  if (m.painScore != null) bits.push(`dor ${m.painScore}/10`);
  if (m.medications?.length) bits.push(`medicações: ${m.medications.join(", ")}`);
  if (m.moodNote) bits.push(m.moodNote);
  return bits.length > 0 ? bits.join(" · ") : null;
}

/**
 * Bloco T5 detalhado — o que muda em relação ao texto solto:
 *  - cada relato ganha a linha de domínios extraídos;
 *  - o topo resume o que o paciente vem mencionando x o que está silencioso
 *    (silêncio nunca vira "zero"), com a janela explícita.
 */
export function formatJournalDomainTierBlock(params: {
  entries: Array<{
    dateLabel: string;
    sourceLabel: string;
    body: string;
    structured?: unknown;
  }>;
  /** Quantas entradas compõem a janela de tendência (padrão: todas). */
  trendWindow?: number;
}): string {
  const { entries } = params;
  if (entries.length === 0) {
    return "(Sem relato próprio do paciente.)";
  }
  const window = Array.isArray(entries)
    ? entries.slice(0, params.trendWindow ?? entries.length)
    : [];
  const windowSummaries = window.map((e) => extractJournalDomains(e.body, e.structured));

  const mentionCount = new Map<JournalDomain, number>();
  for (const summary of windowSummaries) {
    for (const domain of summary.mentioned) {
      mentionCount.set(domain, (mentionCount.get(domain) ?? 0) + 1);
    }
  }

  const trendLines: string[] = [
    `Janela do relato: ${window.length} entrada(s), mais recente primeiro.`,
  ];
  if (mentionCount.size > 0) {
    const mentioned = [...mentionCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([domain, count]) => `${JOURNAL_DOMAIN_LABEL[domain]} (${count}x)`);
    trendLines.push(`Domínios mencionados: ${mentioned.join("; ")}.`);
    const silent = JOURNAL_DOMAINS.filter((d) => !mentionCount.has(d)).map(
      (d) => JOURNAL_DOMAIN_LABEL[d],
    );
    if (silent.length > 0 && silent.length < JOURNAL_DOMAINS.length) {
      trendLines.push(
        `Sem relato na janela (não é ausência de sintoma, é ausência de relato): ${silent.join(", ")}.`,
      );
    }
  } else {
    trendLines.push(
      "Nenhum domínio numérico reconhecido automaticamente — use o texto literal.",
    );
  }
  trendLines.push(
    "Nota: medidas marcadas «estimado» vêm de linguagem leiga (ex.: «3 copos» → 750 ml) e NÃO são medição; texto literal abaixo é a fonte.",
  );

  const detailBlocks = entries.map((entry) => {
    const summary = extractJournalDomains(entry.body, entry.structured);
    const lines = summary.domains
      .filter((d) => d.mentions)
      .map((d) => {
        const described = describeDomain(d);
        return `• ${JOURNAL_DOMAIN_LABEL[d.domain]}${described ? `: ${described}` : " (mencionado, sem medida)"}`;
      });
    return `--- Relato ${entry.dateLabel} (${entry.sourceLabel}) ---
${lines.length > 0 ? lines.join("\n") : "• Sem domínio reconhecido por regra."}
Texto literal:
${sanitizeText(entry.body).slice(0, 1500)}`;
  });

  return [trendLines.join("\n"), "", "Detalhe por relato:", detailBlocks.join("\n\n")].join("\n");
}

/** Versão curta (só tendência) — para o assistente do paciente. */
export function formatJournalDomainTrend(params: {
  entries: Array<{ body: string; structured?: unknown }>;
  trendWindow?: number;
}): string {
  if (params.entries.length === 0) {
    return "(Sem relato próprio do paciente.)";
  }
  return formatJournalDomainTierBlock({
    entries: params.entries.map((e, index) => ({
      dateLabel: `#${index + 1}`,
      sourceLabel: "relato",
      body: e.body,
      structured: e.structured,
    })),
    trendWindow: params.trendWindow,
  });
}
