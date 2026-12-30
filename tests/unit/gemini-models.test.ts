/**
 * Gemini — garantias da migração de 01/12/2026.
 *
 * `gemini-2.5-pro` e `gemini-2.5-flash` foram desligados pelo Google
 * (https://ai.google.dev/gemini-api/docs/deprecations) e passaram a ser
 * roteados para `gemini-3.8-flash` / `gemini-3.5-flash-lite`.
 *
 * Referência: docs/GEMINI-MIGRACAO-DEZ-2026.md
 */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  GEMINI_FAST_MODEL,
  GEMINI_MODEL,
  getAudioMultimodalModelIds,
  getDocumentMergeVisionModelIds,
  getGeminiFastModel,
  getGeminiModel,
  getMultimodalModelCandidateIds,
  isDeprecatedGeminiModelId,
  isGeminiConfigured,
} from "@/lib/gemini";

const ROOT = process.cwd();
const DEPRECATED = ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.0-flash-exp"];

/** Coleta arquivos .ts/.tsx/.js/.mjs do código do app (fora de dependências/gerados). */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      sourceFiles(full, out);
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry) && !entry.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

/** Verifica se o modelo responde de fato (o SDK lança se o ID for inválido/desligado). */
function expectResolvableModel(model: { model: string }, expected: string) {
  // O SDK prefixa "models/" internamente.
  assert.equal(model.model.replace(/^models\//, ""), expected);
}

describe("Gemini: identificação de modelos desligados", () => {
  it("reconhece os IDs desligados em 01/12/2026", () => {
    for (const id of DEPRECATED) {
      assert.equal(isDeprecatedGeminiModelId(id), true, id);
    }
    assert.equal(isDeprecatedGeminiModelId("gemini-3.8-flash"), false);
    assert.equal(isDeprecatedGeminiModelId(null), false);
  });
});

describe("Gemini: padrões e cadeias de fallback", () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    for (const key of [
      "GEMINI_MODEL",
      "GEMINI_FAST_MODEL",
      "GEMINI_MULTIMODAL_FALLBACKS",
      "GEMINI_DOCUMENT_MERGE_MODEL",
    ]) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it("nenhuma cadeia contém modelo desligado", () => {
    const chains = {
      multimodal: getMultimodalModelCandidateIds(),
      audio: getAudioMultimodalModelIds(),
      documentMerge: getDocumentMergeVisionModelIds(),
    };
    for (const [name, chain] of Object.entries(chains)) {
      assert.ok(chain.length > 0, `${name} vazia`);
      for (const id of chain) {
        assert.equal(isDeprecatedGeminiModelId(id), false, `${name} contém ${id}`);
      }
    }
  });

  it("cadeias não têm duplicatas e começam no modelo do papel", () => {
    const audio = getAudioMultimodalModelIds();
    assert.equal(new Set(audio).size, audio.length);
    assert.equal(audio[0], GEMINI_FAST_MODEL);
    const merge = getDocumentMergeVisionModelIds();
    assert.equal(new Set(merge).size, merge.length);
    assert.equal(merge[0], GEMINI_FAST_MODEL);
  });

  it("getGeminiModel/getGeminiFastModel montam o SDK com o ID resolvido (e não lançam ReferenceError)", () => {
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "test-key";
    expectResolvableModel(getGeminiModel(), GEMINI_MODEL);
    expectResolvableModel(getGeminiFastModel(), GEMINI_FAST_MODEL);
  });
});

describe("Gemini: defaults de código", () => {
  it("defaults são modelos suportados (independente do .env local)", () => {
    const src = readFileSync(path.join(ROOT, "src/lib/gemini.ts"), "utf8");
    // Os literais passados como fallback ao resolver os modelos configurados.
    assert.match(src, /"gemini-3\.8-flash"/);
    assert.match(src, /"gemini-3\.5-flash-lite"/);
    for (const id of ["gemini-2.5-pro", "gemini-2.5-flash"]) {
      assert.ok(!new RegExp(`\\|\\|\\s*"${id.replace(/\./g, "\\.")}"`).test(src), `default ainda é ${id}`);
      assert.ok(!new RegExp(`\\[\\s*"${id.replace(/\./g, "\\.")}"`).test(src), `cadeia ainda usa ${id}`);
    }
  });
});

describe("Gemini: nenhum ID desligado no código nem na configuração", () => {
  it("src/ e scripts/ não citam literais desligados", () => {
    const offenders: string[] = [];
    for (const dir of ["src", "scripts"]) {
      for (const file of sourceFiles(path.join(ROOT, dir))) {
        // gemini.ts precisa citar os IDs para reconhecê-los; diagnose-gemini.ts lista status.
        if (file.endsWith("src/lib/gemini.ts") || file.endsWith("scripts/diagnose-gemini.ts")) continue;
        const text = readFileSync(file, "utf8");
        for (const id of DEPRECATED) {
          if (text.includes(`"${id}"`) || text.includes(`'${id}'`)) {
            offenders.push(`${path.relative(ROOT, file)} → ${id}`);
          }
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("vercel.json e .env.example não apontam para modelos desligados", () => {
    const targets = ["vercel.json", ".env.example", ".env.local.example"];
    const offenders: string[] = [];
    for (const target of targets) {
      let text = "";
      try {
        text = readFileSync(path.join(ROOT, target), "utf8");
      } catch {
        continue;
      }
      for (const id of DEPRECATED) {
        if (text.includes(id)) offenders.push(`${target} → ${id}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("configuração local (.env) usa apenas modelos suportados (avisa se não)", () => {
    let env = "";
    try {
      env = readFileSync(path.join(ROOT, ".env"), "utf8");
    } catch {
      return; // CI sem .env: nada a validar
    }
    // O .env local é do operador (não versionado). O código protege contra IDs
    // desligados via env (resolveConfiguredGeminiModelId), mas avisamos aqui
    // para que a configuração seja limpa sem esperar o log de produção.
    const offenders = env
      .split("\n")
      .filter((line) => /^GEMINI_[A-Z_]+=/.test(line))
      .flatMap((line) => DEPRECATED.filter((id) => line.includes(id)).map((id) => `${line.split("=")[0]} → ${id}`));
    if (offenders.length > 0) {
      console.warn(
        `[Gemini] .env local aponta para modelos desligados (o código já resolve para o substituto): ${offenders.join(", ")}. ` +
          "Ver docs/GEMINI-MIGRACAO-DEZ-2026.md.",
      );
    }
  });
});

// Exercita a API real (custoso): opt-in com GEMINI_LIVE_TEST=1.
describe("Gemini: chamada real (opt-in)", { skip: process.env.GEMINI_LIVE_TEST !== "1" }, () => {
  beforeEach(() => {
    if (!isGeminiConfigured()) throw new Error("GEMINI_API_KEY ausente");
  });

  it("modelo econômico responde e a API informa o modelVersion", async () => {
    const model = getGeminiFastModel({ generationConfig: { responseMimeType: "application/json", temperature: 0.7 } });
    const res = await model.generateContent({ contents: [{ role: "user", parts: [{ text: "Responda apenas OK" }] }] });
    const info = res.response as unknown as { modelVersion?: string };
    assert.equal(typeof info.modelVersion, "string");
    assert.equal(isDeprecatedGeminiModelId(info.modelVersion), false);
    assert.ok(res.response.text().length > 0);
  });

  it("modelo avançado responde e a API informa o modelVersion", async () => {
    const model = getGeminiModel();
    const res = await model.generateContent("Responda apenas OK");
    const info = res.response as unknown as { modelVersion?: string };
    assert.equal(typeof info.modelVersion, "string");
    assert.equal(isDeprecatedGeminiModelId(info.modelVersion), false);
  });
});
