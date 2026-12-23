/**
 * RETRIEVAL SOBRE HISTÓRICO LONGO — o que o tier T5 não alcança.
 *
 * PROBLEMA
 * O contexto da Ester usa JANELAS: os últimos N relatos e a última consulta.
 * Perguntas de longo prazo — «como evoluiu a hidratação desde março?», «o que eu
 * relatei sobre tontura no ano passado?» — não têm resposta porque o dado existe
 * no banco mas nunca esteve no orçamento do prompt.
 *
 * SOLUÇÃO EM TRÊS SINAIS, fundidos por score
 *  1. **Estruturado** (determinístico, sem custo): relatos cujo `domains` contém
 *     o domínio perguntado, numa janela de datas. É o sinal mais forte para
 *     medidas (água, Bristol, sono) — responde de imediato, sem IA.
 *  2. **Lexical**: casamento de termos da pergunta no texto do relato/consulta
 *     (cobertura por token, sem stemming pesado — português clínico é simples).
 *     Pega «tontura», «formigamento» quando não há domínio estruturado.
 *  3. **Vetorial** (opcional): embeddings pré-calculados, quando existirem. Se
 *     não houver coluna/índice vetorial, este sinal é simplesmente 0 — nada
 *     quebra.
 *
 * Tudo é puro e testável: entrada → candidatos pontuados → texto do bloco.
 * A consulta ao banco fica em `retrievePatientHistory` (chamada pelo contexto).
 */
import { formatDeclaredMeasures, resolveJournalDomains } from "@/lib/b2c/journal-structured";
import type { JournalDomain } from "@/lib/b2c/journal-domains";

export type RetrievalCandidate = {
  kind: "journal" | "consultation";
  id: string;
  date: Date;
  /** Texto legível (já sem marcador técnico). */
  text: string;
  /** Domínios declarados/extraídos, quando houver. */
  domains?: string[];
  /** Medida legível (ex.: «água 1500 ml · Bristol 2»). */
  declared?: string;
  /** Embedding, se o índice já tiver sido gerado. */
  embedding?: number[] | null;
};

export type RetrievalQuery = {
  /** Pergunta do profissional/paciente. */
  question: string;
  /** Filtro de domínio explícito (detectado ou escolhido). */
  domains?: JournalDomain[];
  /** Limite temporal inferior. */
  since?: Date;
  /** Limite temporal superior (padrão: agora). */
  until?: Date;
};

export type ScoredCandidate = RetrievalCandidate & {
  score: number;
  /** Quais sinais contribuíram — vai no log e na auditoria. */
  reasons: string[];
};

export type RetrievalWeights = {
  structured: number;
  lexical: number;
  vector: number;
  recency: number;
};

export const DEFAULT_RETRIEVAL_WEIGHTS: RetrievalWeights = {
  structured: 1.0,
  lexical: 0.8,
  vector: 0.9,
  recency: 0.15,
};

// ── Detecção de intenção ─────────────────────────────────────────────────────

/** Sinônimos por domínio — o paciente não diz «hidratação», diz «água».
 *
 *  ATENÇÃO: `\b` não reconhece limite antes de letra acentuada («\bágua» nunca
 *  casa). Por isso o `\b` inicial fica só em alternativas ASCII ou usa a forma
 *  `(?:^|[^a-zà-ú])`. Alternativa acentuada vai sem `\b` à esquerda. */
const DOMAIN_KEYWORDS: Record<JournalDomain, RegExp> = {
  hydration: /(?:[aá]guas?\b|\bhidrata|\bl[ií]quidos?\b|\bcopos?\b|\blitros?\b)/i,
  nutrition: /\b(?:alimenta|comida|comeu|refei[çc]|dieta|nutri)\b/i,
  urine: /\b(?:urin|xixi|mij)\b/i,
  stool: /\b(?:fezes|evacua|intestino|bristol|c[oô]c[oô])\b/i,
  sleep: /\b(?:sono|dormi|dormiu|ins[oô]nia)\b/i,
  pain: /\b(?:dor|dores|d[oó]i|analgesia)\b/i,
  medication: /\b(?:rem[eé]dio|medica|medicamento|ades[aã]o|tomou)\b/i,
  mood: /\b(?:humor|[aâ]nimo|ansiedade|tristeza|depress)\b/i,
};

export function detectQueryDomains(question: string): JournalDomain[] {
  const found: JournalDomain[] = [];
  for (const [domain, pattern] of Object.entries(DOMAIN_KEYWORDS) as Array<
    [JournalDomain, RegExp]
  >) {
    if (pattern.test(question)) found.push(domain);
  }
  return found;
}

/** Palavras que não carregam sinal clínico — removidas antes do match lexical.
 *  Cuidado: «água» e termos de domínio NÃO entram aqui — são o sinal. */
const STOPWORDS = new Set(
  `a o as os de da do das dos e ou em no na nos nas um uma uns umas para por com
   que qual quais como quanto quanta quantos quantas foi este esta esse essa
   isso aquilo mais menos muito pouco desde até sobre entre quando onde meu minha
   seu sua dele dela eu voce você paciente relato relatou consulta consultas
   tem teve está estava estar já não sim`.split(/\s+/),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}
function sameToken(a: string, b: string): boolean {
  if (a === b) return true;
  // Prefixo comum ≥ 5 letras cobre «hidrat»/«hidratação», «dorm»/«dormiu».
  const min = Math.min(a.length, b.length);
  return min >= 5 && (a.startsWith(b.slice(0, min)) || b.startsWith(a.slice(0, min)));
}

/** Cobertura: fração de termos da pergunta presentes no texto (0–1). */
export function lexicalScore(queryTokens: string[], text: string): number {
  if (queryTokens.length === 0) return 0;
  const textTokens = tokenize(text);
  if (textTokens.length === 0) return 0;
  let hits = 0;
  for (const queryToken of queryTokens) {
    if (textTokens.some((token) => sameToken(queryToken, token))) hits += 1;
  }
  return hits / queryTokens.length;
}

/**
 * Normaliza L2. O Gemini devolve vetores já normalizados quando usa a dimensão
 * nativa (3072); com `outputDimensionality` menor ele NÃO renormaliza, então
 * normalizar aqui é obrigatório para o cosseno não vir distorcido.
 */
export function l2Normalize(vector: number[]): number[] {
  let norm = 0;
  for (const value of vector) norm += value * value;
  if (norm === 0) return vector;
  const scale = 1 / Math.sqrt(norm);
  return vector.map((value) => value * scale);
}

export function cosineSimilarity(a: number[], b: number[]): number {  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Decaimento exponencial: 1 no dia de hoje, ~0,5 após `halfLifeDays`. */
export function recencyScore(date: Date, now: Date, halfLifeDays = 180): number {
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  if (!Number.isFinite(days)) return 0;
  if (days <= 0) return 1;
  return Math.pow(0.5, days / halfLifeDays);
}

// ── Ranqueamento ─────────────────────────────────────────────────────────────

export function scoreCandidates(params: {
  candidates: RetrievalCandidate[];
  query: RetrievalQuery;
  /** Embedding da pergunta, quando o índice vetorial estiver ligado. */
  queryEmbedding?: number[] | null;
  weights?: Partial<RetrievalWeights>;
  now?: Date;
  /** Score mínimo para entrar no bloco (evita trazer ruído). */
  threshold?: number;
}): ScoredCandidate[] {
  const weights = { ...DEFAULT_RETRIEVAL_WEIGHTS, ...(params.weights ?? {}) };
  const now = params.now ?? new Date();
  const threshold = params.threshold ?? 0.25;
  const queryTokens = tokenize(params.query.question);
  const wantedDomains =
    params.query.domains && params.query.domains.length > 0
      ? params.query.domains
      : detectQueryDomains(params.query.question);

  const since = params.query.since?.getTime() ?? null;
  const until = params.query.until?.getTime() ?? now.getTime();

  const scored: ScoredCandidate[] = [];
  for (const candidate of params.candidates) {
    const time = candidate.date.getTime();
    if (since != null && time < since) continue;
    if (time > until) continue;

    const reasons: string[] = [];
    let score = 0;

    // 1. Estruturado — só quando o domínio foi pedido/detectado.
    if (wantedDomains.length > 0 && candidate.domains && candidate.domains.length > 0) {
      const matches = wantedDomains.filter((domain) =>
        candidate.domains!.includes(domain),
      );
      if (matches.length > 0) {
        score += weights.structured * (matches.length / wantedDomains.length);
        reasons.push(`domínio ${matches.join("+")}`);
      }
    }

    // 2. Lexical — cobertura de termos da pergunta.
    const lexical = lexicalScore(queryTokens, candidate.text);
    if (lexical > 0) {
      score += weights.lexical * lexical;
      reasons.push(`texto ${Math.round(lexical * 100)}%`);
    }

    // 3. Vetorial — opcional.
    if (params.queryEmbedding && candidate.embedding) {
      const cosine = cosineSimilarity(params.queryEmbedding, candidate.embedding);
      if (cosine > 0) {
        score += weights.vector * cosine;
        reasons.push(`semântica ${cosine.toFixed(2)}`);
      }
    }

    // Recência só ORDENA — nunca cria evidência sozinha.
    if (score > 0) {
      const recency = recencyScore(candidate.date, now);
      score += weights.recency * recency;
      reasons.push("recência");
    }

    if (score < threshold) continue;
    scored.push({ ...candidate, score, reasons });
  }

  return scored.sort((a, b) => b.score - a.score);
}

/**
 * Bloco do prompt (tier `T3.5_retrieval`).
 *
 * Fica ENTRE T3 (exames) e T4 (consulta gravada) em confiança: é dado do
 * paciente recuperado por busca, então vale menos que a consulta mais recente e
 * mais que a janela de relatos — o propósito é justamente alcançar o que a
 * janela não vê. Cada item leva data e id, para o modelo citar e o profissional
 * conferir.
 */
export function formatRetrievalBlock(params: {
  candidates: ScoredCandidate[];
  query: RetrievalQuery;
  /** Orçamento em caracteres do bloco. */
  maxChars: number;
}): string {
  const { candidates, query, maxChars } = params;
  if (candidates.length === 0) {
    return "Nenhum registro além da janela recente corresponde à busca. Ausência de resultado NÃO significa ausência do sintoma — significa que o histórico recuperado não tem registro com esses termos.";
  }
  const header = [
    "BUSCA NO HISTÓRICO LONGO (além da janela recente):",
    `- Termos: ${query.question.slice(0, 160)}`,
    query.domains?.length ? `- Domínios pedidos: ${query.domains.join(", ")}` : null,
    query.since ? `- Desde: ${query.since.toISOString().slice(0, 10)}` : null,
    "- Estes itens vêm de busca, não são a janela recente. Cite pela data. Não extrapole: se a medida estiver marcada como estimada, diga que é aproximada.",
  ]
    .filter(Boolean)
    .join("\n");

  const lines: string[] = [];
  let used = header.length;
  for (const candidate of candidates) {
    const date = candidate.date.toISOString().slice(0, 10);
    const label = candidate.kind === "journal" ? "relato" : "consulta";
    const declared = candidate.declared ? ` — medidas: ${candidate.declared}` : "";
    const body = candidate.text.replace(/\s+/g, " ").trim();
    const line = `- [${date} · ${label} · ${candidate.id.slice(-6)}]${declared} ${body}`;
    if (used + line.length > maxChars) break;
    lines.push(line.length > 900 ? `${line.slice(0, 900)}…` : line);
    used += line.length;
  }
  if (lines.length === 0) {
    return `${header}\n(melhores resultados excedem o orçamento do bloco — reformule ou peça um período mais curto)`;
  }
  return `${header}\n${lines.join("\n")}`;
}

/**
 * Converte uma linha do banco (já com `domains`) em candidato.
 * A medida legível é derivada da coluna — o texto que vai ao prompt é o texto
 * livre, sem o marcador técnico antigo.
 */
export function journalRowToCandidate(row: {
  id: string;
  body: string;
  domains?: unknown;
  createdAt: Date;
  embedding?: number[] | null;
}): RetrievalCandidate {
  const resolved = resolveJournalDomains(row);
  const declared = formatDeclaredMeasures(resolved);
  const withoutMarker = (() => {
    const marker = "⚠ medidas declaradas:";
    const index = row.body.indexOf(marker);
    return index >= 0 ? row.body.slice(0, index).trim() : row.body;
  })();
  return {
    kind: "journal",
    id: row.id,
    date: row.createdAt,
    text: withoutMarker,
    domains: resolved?.domains ? Object.keys(resolved.domains) : undefined,
    declared: declared || undefined,
    embedding: row.embedding ?? null,
  };
}

export function summaryRowToCandidate(row: {
  id: string;
  translatedExplanation: string;
  originalText?: string | null;
  createdAt: Date;
  structured?: unknown;
}): RetrievalCandidate {
  const embedding = readSummaryEmbedding(row.structured);
  return {
    kind: "consultation",
    id: row.id,
    date: row.createdAt,
    text: [row.translatedExplanation, row.originalText ?? ""].filter(Boolean).join(" "),
    embedding,
  };
}

/**
 * O vetor da consulta mora em `ClinicalSummary.structured.embedding` — coluna
 * JSON já existente, então NÃO é preciso migração para o sinal semântico das
 * consultas (só para os relatos, via `healthJournalEmbedding`).
 */
export function readSummaryEmbedding(structured: unknown): number[] | null {
  if (!structured || typeof structured !== "object") return null;
  const raw = (structured as { embedding?: unknown }).embedding;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.every((n) => typeof n === "number" && Number.isFinite(n))
    ? (raw as number[])
    : null;
}
