/**
 * Verifica o CAMINHO DE CÓDIGO da migração Gemini nos pontos que importam,
 * sem depender de TTS (cota do AI Studio esgotada):
 *   1. áudio inline → transcribeEvolutionAudioWithGeminiFlash (fase 1, econômico)
 *   2. áudio inline → generateContentSafeWithModelFallback + getAudioMultimodalModelIds
 *   3. texto        → structureEvolutionJsonFromParts (fase 2 real, com DeepSeek/Gemini)
 *
 * Usa um WAV local (beeps com cadência): a transcrição não precisa ser correta —
 * o que validamos é que os modelos novos aceitam o Part inline, devolvem
 * modelVersion e o pipeline de estruturação continua parseando JSON.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Part } from "@google/generative-ai";

const wav = readFileSync("/tmp/smoke-local.wav");
const audioPart: Part = { inlineData: { data: wav.toString("base64"), mimeType: "audio/wav" } };

const { transcribeEvolutionAudioWithGeminiFlash, structureEvolutionJsonFromParts } = await import(
  "@/lib/evolution-llm-fallback"
);
const {
  generateContentSafeWithModelFallback,
  getAudioMultimodalModelIds,
  GEMINI_MODEL,
  GEMINI_FAST_MODEL,
  isDeprecatedGeminiModelId,
} = await import("@/lib/gemini");
const {
  clinicalGenerationConfig,
  CLINICAL_STRICT_EXTRACTION_POLICY,
  llmEvolutionCoreFieldsSchema,
} = await import("@/lib/clinical-harness");

console.log(`GEMINI_MODEL=${GEMINI_MODEL} GEMINI_FAST_MODEL=${GEMINI_FAST_MODEL}`);
assert.ok(!isDeprecatedGeminiModelId(GEMINI_MODEL));
assert.ok(!isDeprecatedGeminiModelId(GEMINI_FAST_MODEL));
const chain = getAudioMultimodalModelIds();
console.log(`cadeia multimodal: ${chain.join(" → ")}`);
assert.ok(chain.every((m) => !isDeprecatedGeminiModelId(m)));

console.log("\n=== 1. transcrição de áudio inline (fase 1) ===");
const t0 = Date.now();
const transcript = await transcribeEvolutionAudioWithGeminiFlash(audioPart, 120_000);
console.log(`OK em ${((Date.now() - t0) / 1000).toFixed(1)}s · resposta ${transcript.length} chars`);
assert.equal(typeof transcript, "string");

console.log("\n=== 2. fallback multimodal com log de modelo ===");
const mm = await generateContentSafeWithModelFallback(
  { generationConfig: { temperature: 0.1, maxOutputTokens: 256 } },
  [audioPart, { text: "Em uma frase, descreva o que há no áudio." }],
  120_000,
  getAudioMultimodalModelIds(),
);
console.log(`modelUsed=${mm.modelUsed} responseModel=${mm.responseModel}`);
assert.ok(mm.result.response.text().length > 0, "resposta vazia");

console.log("\n=== 3. estruturação JSON (fase 2 real) ===");
const prompt = [
  "POLITICA DE EXTRACAO ESTRITA (resumo): use só o que está no texto; não invente.",
  'Devolva SOMENTE JSON com as chaves: {"queixa":"...","diagnostico":"...","conduta":"..."}.',
  "Texto do profissional:",
  "Paciente João da Silva, 40 anos, refere dor lombar há 5 dias, nega febre.",
  "Exame: dor à palpação lombar. Conduta: analgesia.",
].join("\n");

const t1 = Date.now();
const text = await structureEvolutionJsonFromParts(CLINICAL_STRICT_EXTRACTION_POLICY, [{ text: prompt }], 180_000);
console.log(`OK em ${((Date.now() - t1) / 1000).toFixed(1)}s · ${text.length} chars`);
console.log(text.slice(0, 400));

// Contrato do que o pipeline aceita: JSON parseável; o schema é passthrough.
const jsonText = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
const obj = JSON.parse(jsonText) as Record<string, unknown>;
assert.equal(typeof obj, "object");
const normalized = llmEvolutionCoreFieldsSchema.safeParse(obj);
assert.ok(normalized.success, "JSON fora do contrato: " + (normalized.success ? "" : normalized.error.message));
console.log("chaves:", Object.keys(obj).join(", "));

console.log("\n✅ Caminho de código da evolução por áudio validado com os modelos Gemini 3.");
