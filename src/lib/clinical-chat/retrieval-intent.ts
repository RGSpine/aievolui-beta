/**
 * Quando vale a pena varrer o histórico longo?
 *
 * O contexto da Ester já carrega T1–T7 a cada mensagem. Buscar no banco em toda
 * pergunta seria custo sem ganho (e o bloco T3.5 roubaria espaço de tiers mais
 * confiáveis). A busca só entra quando a pergunta aponta para FORA da janela:
 *
 *  - referência temporal explícita («desde março», «no ano passado», «em 2024»);
 *  - comparação de evolução («evoluiu», «melhorou», «piorou», «tendência»);
 *  - domínio estruturado citado («hidratação», «sono», «Bristol»…);
 *  - «já», «alguma vez», «sempre» — histórico por natureza.
 *
 * É uma decisão determinística e testável; o modelo nunca "decide" buscar.
 */
import { detectQueryDomains } from "@/lib/clinical-chat/history-retrieval";
import type { JournalDomain } from "@/lib/b2c/journal-domains";

export type RetrievalIntent = {
  retrieve: boolean;
  domains: JournalDomain[];
  /** Janela sugerida; `undefined` = padrão de 12 meses. */
  sinceMonths?: number;
  /** Motivo legível — vai para o log. */
  reason: string;
};

const MONTHS = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const EXPLICIT_YEAR = /\b(?:19|20)\d{2}\b/;
const RELATIVE_PAST =
  /\b(?:ano passado|m[eê]s passado|semestre passado|h[aá]\s+(?:um|dois|tr[eê]s|\d+)\s+(?:ano|anos|m[eê]s|meses))\b/i;
const TREND =
  /\b(?:evolu|tend[eê]ncia|melhor(?:ou|ando)?|pior(?:ou|ando)?|piora|desde|ao longo|hist[oó]rico|retrospect)\b/i;
const EVER = /\b(?:j[aá]\s+(?:teve|sentiu|relatou|falou|passou)|alguma vez|sempre|nunca relatou)\b/i;

/** Extrai a janela temporal explícita, quando houver. */
export function detectSinceMonths(question: string): number | undefined {
  const normalized = question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const yearMatch = EXPLICIT_YEAR.exec(normalized);
  if (yearMatch) {
    const year = Number(yearMatch[0]);
    const now = new Date();
    const months = (now.getFullYear() - year) * 12 + now.getMonth() + 1;
    return Math.min(Math.max(months, 1), 240);
  }

  const namedMonth = MONTHS.find((month) => normalized.includes(month));
  if (namedMonth) {
    const monthIndex = MONTHS.indexOf(namedMonth);
    const now = new Date();
    // Quantos meses atrás está o início do mês citado (1º dia).
    let months = now.getMonth() + 1 - (monthIndex + 1);
    // Se o mês citado ainda não chegou neste ano, é do ano anterior.
    if (months < 0) months += 12;
    return Math.max(months + 1, 1);
  }

  if (/\b(?:ano passado|h[aá]\s+(?:um|dois)\s+anos?)\b/i.test(normalized)) return 24;
  if (/\b(?:semestre|h[aá]\s+(?:seis|\d+)\s+meses)\b/i.test(normalized)) return 6;
  if (/\bmes passado\b/i.test(normalized)) return 2;
  return undefined;
}

export function shouldRetrieveHistory(question: string): RetrievalIntent {
  const trimmed = question.trim();
  if (trimmed.length < 8) {
    return { retrieve: false, domains: [], reason: "pergunta curta" };
  }

  const domains = detectQueryDomains(trimmed);
  const sinceMonths = detectSinceMonths(trimmed);
  const hasTrend = TREND.test(trimmed);
  const hasEver = EVER.test(trimmed);

  if (sinceMonths !== undefined) {
    return {
      retrieve: true,
      domains,
      sinceMonths,
      reason: "janela temporal explícita",
    };
  }
  if (hasTrend) {
    return { retrieve: true, domains, reason: "pergunta de evolução" };
  }
  if (hasEver) {
    return { retrieve: true, domains, sinceMonths: 36, reason: "referência histórica" };
  }
  if (domains.length > 0) {
    return { retrieve: true, domains, sinceMonths: 6, reason: "domínio estruturado" };
  }
  return { retrieve: false, domains: [], reason: "pergunta pontual (janela recente basta)" };
}
