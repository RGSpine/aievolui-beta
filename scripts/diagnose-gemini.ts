/**
 * Diagnóstico rápido da API Gemini (modelos, multimodal, áudio mínimo).
 * Uso: npx tsx scripts/diagnose-gemini.ts
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";

loadEnvFromProjectRoot();

async function loadGemini() {
  return import("../src/lib/gemini");
}

async function loadDeepSeek() {
  return import("../src/lib/deepseek");
}

import { GoogleGenerativeAI } from "@google/generative-ai";
import { buildSilentPcmWavBuffer } from "./lib/silent-wav";

const apiKeyRaw = process.env.GEMINI_API_KEY?.trim();
if (!apiKeyRaw) {
  console.error("GEMINI_API_KEY ausente");
  process.exit(1);
}
const apiKey: string = apiKeyRaw;

async function testModel(modelId: string, textOnly = true): Promise<void> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: modelId });
  const start = Date.now();
  try {
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: 'Responda só: {"ok":true}' }] }],
    });
    const t = result.response.text().slice(0, 80);
    console.log(`  OK  ${modelId} (${Date.now() - start}ms) → ${t.replace(/\n/g, " ")}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const status =
      e && typeof e === "object" && "status" in e ? String((e as { status: unknown }).status) : "?";
    console.log(`  FAIL ${modelId} [${status}] (${Date.now() - start}ms) → ${msg.slice(0, 200)}`);
  }
}

async function testMultimodalChain(
  getMultimodalModelCandidateIds: () => string[],
  generateContentSafeWithModelFallback: typeof import("../src/lib/gemini").generateContentSafeWithModelFallback,
): Promise<void> {
  const ids = getMultimodalModelCandidateIds();
  console.log("\nCadeia multimodal:", ids.join(" → "));
  try {
    const { modelUsed } = await generateContentSafeWithModelFallback(
      { generationConfig: { maxOutputTokens: 64 } },
      "Diga apenas a palavra: teste",
      30_000,
    );
    console.log(`  generateContentSafeWithModelFallback OK → ${modelUsed}`);
  } catch (e) {
    console.log(
      `  generateContentSafeWithModelFallback FAIL →`,
      e instanceof Error ? e.message : e,
    );
  }
}

async function testTinyWav(getMultimodalModelCandidateIds: () => string[]): Promise<void> {
  const wavB64 = buildSilentPcmWavBuffer(0.5, 16000).toString("base64");
  const ids = getMultimodalModelCandidateIds().slice(0, 3);
  console.log("\nÁudio silencioso (WAV) nos 3 primeiros modelos da cadeia:");
  for (const modelId of ids) {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: modelId });
    const start = Date.now();
    try {
      await model.generateContent({
        contents: [
          {
            role: "user",
            parts: [
              { text: "Transcreva o áudio em uma frase curta ou diga [silêncio]." },
              { inlineData: { mimeType: "audio/wav", data: wavB64 } },
            ],
          },
        ],
      });
      console.log(`  OK  ${modelId} aceitou audio/wav (${Date.now() - start}ms)`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`  FAIL ${modelId} audio → ${msg.slice(0, 180)}`);
    }
  }
}

async function main() {
  const gemini = await loadGemini();
  const deepseek = await loadDeepSeek();

  console.log("=== Diagnóstico IA AI.Evolui ===\n");
  console.log("Gemini configurado:", gemini.isGeminiConfigured());
  console.log("GEMINI_MODEL (efetivo):", gemini.GEMINI_MODEL);
  console.log("GEMINI_FAST_MODEL:", gemini.GEMINI_FAST_MODEL);
  console.log("Cadeia áudio (Flash primeiro):", gemini.getAudioMultimodalModelIds().join(" → "));
  console.log("DeepSeek configurado:", deepseek.isDeepSeekConfigured());
  console.log("DEEPSEEK_MODEL:", deepseek.getDeepSeekModel());
  console.log(
    "CRON_SECRET:",
    process.env.CRON_SECRET?.trim() ? "definido" : "AUSENTE — jobs async podem ficar QUEUED",
  );

  const modelsToProbe = [
    gemini.GEMINI_MODEL,
    gemini.GEMINI_FAST_MODEL,
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-3.1-pro-preview",
  ];
  const unique = [...new Set(modelsToProbe)];
  console.log("\nTeste texto por modelo:");
  for (const m of unique) {
    await testModel(m);
  }

  await testMultimodalChain(
    gemini.getMultimodalModelCandidateIds,
    gemini.generateContentSafeWithModelFallback,
  );
  await testTinyWav(gemini.getMultimodalModelCandidateIds);

  if (deepseek.isDeepSeekConfigured()) {
    console.log("\nTeste DeepSeek (texto):");
    try {
      const t = await deepseek.generateTextWithDeepSeek({
        userPrompt: 'Responda só: {"ok":true}',
        timeoutMs: 30_000,
        maxTokens: 32,
      });
      console.log(`  OK DeepSeek → ${t.slice(0, 60)}`);
    } catch (e) {
      console.log(`  FAIL DeepSeek →`, e instanceof Error ? e.message : e);
    }
  }

  console.log("\n=== Fim ===");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
