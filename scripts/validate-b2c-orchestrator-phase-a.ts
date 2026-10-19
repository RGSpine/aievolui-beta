/**
 * Validação offline da Fase A (sem DB / sem LLM).
 * Uso: npx tsx scripts/validate-b2c-orchestrator-phase-a.ts
 */
import assert from "node:assert/strict";
import { classifyB2cOrchestratorRisk } from "../src/lib/b2c/orchestrator-risk";
import { matchCanonicalProductFaq } from "../src/lib/b2c/canonical-faq";
import { managerDraftNeedsDeepSeekRefine } from "../src/lib/b2c/manager-refine-policy";

type Case = {
  name: string;
  text: string;
  expectRisk: "R0" | "R1" | "R2";
  expectPipelineHint: string;
};

const cases: Case[] = [
  {
    name: "emergência",
    text: "Estou com falta de ar",
    expectRisk: "R2",
    expectPipelineHint: "r2-canonical",
  },
  {
    name: "tarefa/retorno",
    text: "Qual meu próximo retorno?",
    expectRisk: "R0",
    expectPipelineHint: "r0-zero-llm",
  },
  {
    name: "FAQ produto",
    text: "O assessor substitui uma consulta?",
    expectRisk: "R0",
    expectPipelineHint: "r0-zero-llm",
  },
  {
    name: "vitrine",
    text: "Quero um fisioterapeuta na vitrine",
    expectRisk: "R0",
    expectPipelineHint: "r0-zero-llm",
  },
  {
    name: "clínico",
    text: "Tenho dor lombar e formigamento",
    expectRisk: "R1",
    expectPipelineHint: "r1-manager-flash",
  },
];

let failed = 0;
for (const c of cases) {
  const d = classifyB2cOrchestratorRisk(c.text);
  try {
    assert.equal(d.risk, c.expectRisk, `${c.name}: risk`);
    if (c.expectRisk === "R0" && c.name === "FAQ produto") {
      assert.ok(matchCanonicalProductFaq(c.text), "FAQ deve casar");
    }
    if (c.expectRisk === "R1") {
      assert.equal(d.wantsProfessional, false);
    }
    console.log(`OK  ${c.name} → ${d.risk}/${d.intent} (pipeline alvo: ${c.expectPipelineHint})`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${c.name}`, e);
  }
}

assert.equal(
  managerDraftNeedsDeepSeekRefine(
    {
      urgency: "routine",
      symptoms: [],
      specialtyHints: [],
      suggestedProfileIds: ["x"],
    },
    true,
  ),
  false,
);
assert.equal(
  managerDraftNeedsDeepSeekRefine(
    {
      urgency: "soon",
      symptoms: [],
      specialtyHints: [],
      suggestedProfileIds: [],
    },
    false,
  ),
  true,
);
console.log("OK  DeepSeek policy");

if (failed > 0) {
  console.error(`\nFase A: ${failed} falha(s)`);
  process.exit(1);
}
console.log("\nFase A: validação offline OK");
