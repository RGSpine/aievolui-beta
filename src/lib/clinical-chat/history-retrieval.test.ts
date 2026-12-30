import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cosineSimilarity,
  detectQueryDomains,
  formatRetrievalBlock,
  l2Normalize,
  lexicalScore,
  readSummaryEmbedding,
  scoreCandidates,
  tokenize,
  type RetrievalCandidate,
} from "./history-retrieval";
import { detectSinceMonths, shouldRetrieveHistory } from "./retrieval-intent";

function journal(
  id: string,
  daysAgo: number,
  text: string,
  domains?: string[],
): RetrievalCandidate {
  return {
    kind: "journal",
    id,
    date: new Date(Date.now() - daysAgo * 86_400_000),
    text,
    domains,
  };
}

test("intent: pergunta pontual não dispara busca", () => {
  assert.equal(shouldRetrieveHistory("Qual a dose atual do losartana?").retrieve, false);
});

test("intent: evolução e janela temporal disparam busca", () => {
  assert.equal(shouldRetrieveHistory("Como evoluiu o sono nas últimas semanas?").retrieve, true);
  const intent = shouldRetrieveHistory("O que ele relatou sobre tontura desde março?");
  assert.equal(intent.retrieve, true);
  assert.ok((intent.sinceMonths ?? 0) >= 1);
});

test("intent: domínio estruturado detectado puxa busca curta", () => {
  const intent = shouldRetrieveHistory("E a hidratação dele, como está?");
  assert.equal(intent.retrieve, true);
  assert.deepEqual(intent.domains, ["hydration"]);
  assert.equal(intent.sinceMonths, 6);
});

test("intent: ano explícito vira janela em meses", () => {
  const year = new Date().getFullYear() - 1;
  const months = detectSinceMonths(`O que ele sentiu em ${year}?`);
  assert.ok(months && months >= 12, `esperado >= 12, veio ${months}`);
});

test("detectQueryDomains: água, fezes e sono", () => {
  assert.deepEqual(detectQueryDomains("quanto de água e como estão as fezes e o sono?"), [
    "hydration",
    "stool",
    "sleep",
  ]);
});

test("lexical: cobertura por token ignora stopwords clínicas", () => {
  const tokens = tokenize("relatou tontura e formigamento nas mãos");
  assert.ok(tokens.includes("tontura"));
  assert.ok(tokens.includes("formigamento"));
  assert.equal(lexicalScore(tokens, "Paciente com tontura ao levantar."), 1 / 3);
  assert.equal(lexicalScore(tokens, "Relato sem queixas."), 0);
});

test("score: domínio estruturado vence relato genérico recente", () => {
  const candidates = [
    journal("a", 1, "Relato sem queixas relevantes.", []),
    journal("b", 90, "Bebi 1200 ml de água no dia.", ["hydration"]),
  ];
  const scored = scoreCandidates({
    candidates,
    query: { question: "Como está a hidratação dele?", domains: ["hydration"] },
    threshold: 0.3,
  });
  assert.equal(scored[0]?.id, "b");
  assert.ok(scored[0]!.reasons.some((r) => r.includes("domínio")));
});

test("score: fora da janela temporal é descartado", () => {
  const old = journal("old", 500, "Bebi 1500 ml de água.", ["hydration"]);
  const scored = scoreCandidates({
    candidates: [old],
    query: {
      question: "hidratação",
      domains: ["hydration"],
      since: new Date(Date.now() - 30 * 86_400_000),
    },
    threshold: 0.3,
  });
  assert.equal(scored.length, 0);
});

test("bloco: cita data, rótulo e respeita orçamento", () => {
  const scored = scoreCandidates({
    candidates: [journal("abcdef123456", 10, "Bebi 1200 ml de água.", ["hydration"])],
    query: { question: "hidratação", domains: ["hydration"] },
    threshold: 0.3,
  });
  const block = formatRetrievalBlock({
    candidates: scored,
    query: { question: "hidratação", domains: ["hydration"] },
    maxChars: 3_500,
  });
  assert.match(block, /BUSCA NO HISTÓRICO LONGO/);
  assert.match(block, /relato/);
  assert.match(block, /\d{4}-\d{2}-\d{2}/);
});

test("bloco: resultado vazio avisa que ausência não é negativa clínica", () => {
  const block = formatRetrievalBlock({
    candidates: [],
    query: { question: "tontura em 2024" },
    maxChars: 3_500,
  });
  assert.match(block, /NÃO significa ausência do sintoma/);
});

// ── Sinal vetorial ───────────────────────────────────────────────────────────

test("l2Normalize: módulo vira 1 e vetor zero não explode", () => {
  const unit = l2Normalize([3, 4]);
  assert.equal(Number(Math.hypot(...unit).toFixed(6)), 1);
  assert.deepEqual(l2Normalize([0, 0, 0]), [0, 0, 0]);
});

test("cosineSimilarity: idêntico = 1, ortogonal = 0, dimensão errada = 0", () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 0], [1, 0, 0]), 0);
});

test("score: embedding próximo sobe mesmo sem termo em comum", () => {
  // «caiu a pressão ao levantar» ≠ «hipotensão postural» lexicalmente,
  // mas é o mesmo fato clínico — é exatamente aqui que o vetor ganha.
  const candidate: RetrievalCandidate = {
    kind: "journal",
    id: "vec1",
    date: new Date(),
    text: "Senti fraqueza quando me levantei rápido da cama.",
    embedding: [0.9, 0.1, 0.0],
  };
  const scored = scoreCandidates({
    candidates: [candidate],
    query: { question: "hipotensão postural" },
    queryEmbedding: [1, 0, 0],
    threshold: 0.3,
  });
  assert.equal(scored.length, 1);
  assert.ok(scored[0]!.reasons.some((r) => r.startsWith("semântica")));
});

test("score: vetor longe NÃO passa no threshold sozinho", () => {
  const candidate: RetrievalCandidate = {
    kind: "journal",
    id: "vec2",
    date: new Date(),
    text: "Relato sobre outro assunto qualquer.",
    embedding: [0, 1, 0],
  };
  const scored = scoreCandidates({
    candidates: [candidate],
    query: { question: "hipotensão postural" },
    queryEmbedding: [1, 0, 0],
    threshold: 0.3,
  });
  assert.equal(scored.length, 0);
});

test("readSummaryEmbedding: lê structured.embedding e ignora lixo", () => {
  assert.deepEqual(readSummaryEmbedding({ embedding: [0.1, 0.2] }), [0.1, 0.2]);
  assert.equal(readSummaryEmbedding(null), null);
  assert.equal(readSummaryEmbedding({}), null);
  assert.equal(readSummaryEmbedding({ embedding: "x" }), null);
  assert.equal(readSummaryEmbedding({ embedding: [0.1, "a"] }), null);
});
