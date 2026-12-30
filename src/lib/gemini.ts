/**
 * Configuração central do Google Gemini para todo o sistema EvoluAI.
 *
 * MODELO PADRÃO (avançado): gemini-3.8-flash
 * MODELO RÁPIDO (econômico): gemini-3.5-flash-lite
 *
 * Histórico: até 01/12/2026 os padrões eram `gemini-2.5-pro` e
 * `gemini-2.5-flash`. O Google desligou os dois e passou a roteá-los
 * automaticamente para `gemini-3.8-flash` / `gemini-3.5-flash-lite`
 * (https://ai.google.dev/gemini-api/docs/deprecations), mantendo o preço do
 * modelo substituto. Os IDs foram fixados explicitamente para não depender do
 * roteamento automático. Ver `docs/GEMINI-MIGRACAO-DEZ-2026.md`.
 *
 * Para sobrescrever sem alterar código, defina no .env:
 *   GEMINI_MODEL=<outro-modelo>
 *   GEMINI_FAST_MODEL=<outro-modelo-flash>
 *   GEMINI_MULTIMODAL_FALLBACKS=modeloA,modeloB  (evolução/anexos: tenta em cadeia se o principal falhar)
 *   GEMINI_DOCUMENT_MERGE_MODEL=gemini-3.5-flash-lite  (prioridade ao processar só anexos no rascunho do documento)
 *   GEMINI_EVOLUTION_JSON_MIME=1  (força application/json na resposta da evolução — opcional)
 *
 * Nenhum ID desligado é aceito, nem via env: ver `DEPRECATED_GEMINI_MODEL_IDS`.
 * Todas as respostas logam qual modelo respondeu (`modelVersion` da API).
 *
 * Este arquivo é o ÚNICO lugar onde os modelos são definidos.
 * Todos os outros módulos devem importar daqui.
 *
 * Distribuição de modelos:
 *
 * PRO (getGeminiModel):
 *   - Evoluções clínicas (ai.ts → generateEvolution)
 *   - Extração de métricas (metrics/generate)
 *   - Geração de documentos com templates (generated-documents.ts)
 *
 * FLASH (getGeminiFastModel):
 *   - Revisão na geração de documentos (generated-documents.ts → reviseClinicalDocumentDraft: Flash ou Pro conforme templates / evoluções)
 */

import {
  GoogleGenerativeAI,
  GoogleGenerativeAIFetchError,
  type GenerativeModel,
  type ModelParams,
  type GenerateContentResult,
  type Part,
} from "@google/generative-ai";

/** Tentativas máximas quando a API devolve 429/503 (sobrecarga / indisponibilidade). */
const OVERLOAD_MAX_ATTEMPTS = 5;

/** Erro 429/503 ou equivalente — candidato a próximo modelo na cadeia multimodal. */
export function isRetryableOverloadError(err: unknown): boolean {
  if (err instanceof GoogleGenerativeAIFetchError) {
    const s = err.status;
    if (s === 429 || s === 503) return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /429|503|Service Unavailable|Too Many Requests|high demand|RESOURCE_EXHAUSTED|resource exhausted/i.test(
    msg,
  );
}

function overloadBackoffMs(zeroBasedAttempt: number): number {
  const cap = 20_000;
  const base = 1500;
  return Math.min(cap, base * 2 ** zeroBasedAttempt);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Gemini v1beta: cada elemento de `parts` tem de ser `{ text }` ou `{ inlineData }`, nunca string solta.
 * Sem isto a API devolve 400 em contents[0].parts[0].
 */
function normalizeUserContentPartsToParts(content: string | Part[]): Part[] {
  if (typeof content === "string") {
    return [{ text: content }];
  }
  const out: Part[] = [];
  for (const p of content) {
    if (typeof p === "string") {
      out.push({ text: p });
    } else {
      out.push(p);
    }
  }
  return out;
}

/**
 * IDs desligados pelo Google. Desde 01/12/2026 os endpoints de `gemini-2.5-pro`
 * e `gemini-2.5-flash` são roteados automaticamente para outros modelos e
 * cobrados como eles; `gemini-2.0-flash*` devolvem 404. Nenhum deles é aceito,
 * mesmo vindo do `.env`.
 */
const GEMINI_DEPRECATION_DATE = "2026-12-01";

const DEPRECATED_GEMINI_MODEL_REPLACEMENTS: Readonly<Record<string, string>> = {
  "gemini-2.5-pro": "gemini-3.8-flash",
  "gemini-2.5-flash": "gemini-3.5-flash-lite",
  "gemini-2.5-flash-preview-09-2025": "gemini-3.5-flash-lite",
  "gemini-2.0-flash": "gemini-3.6-flash",
  "gemini-2.0-flash-001": "gemini-3.6-flash",
  "gemini-2.0-flash-exp": "gemini-3.6-flash",
  "gemini-2.0-flash-lite": "gemini-3.1-flash-lite",
  "gemini-2.0-flash-lite-001": "gemini-3.1-flash-lite",
};

const DEPRECATED_GEMINI_MODEL_IDS = new Set(Object.keys(DEPRECATED_GEMINI_MODEL_REPLACEMENTS));

/** IDs estáveis usados como último recurso nas cadeias de fallback. */
const GEMINI_STABLE_FALLBACK_MODEL_IDS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"] as const;

export function isDeprecatedGeminiModelId(modelId: string | null | undefined): boolean {
  if (!modelId) return false;
  return DEPRECATED_GEMINI_MODEL_IDS.has(modelId.trim());
}

/**
 * Resolve um ID configurado, trocando modelos desligados pelo substituto
 * oficial e registrando a troca. Se o substituto for igual ao fallback do
 * papel (`fallbackId`), usa o fallback para não duplicar a cadeia.
 */
function resolveConfiguredGeminiModelId(
  envVar: string,
  configured: string | null | undefined,
  fallbackId: string,
): string {
  const value = configured?.trim();
  if (!value) return fallbackId;
  if (isDeprecatedGeminiModelId(value)) {
    const replacement = DEPRECATED_GEMINI_MODEL_REPLACEMENTS[value];
    console.warn(
      `[Gemini] ${envVar}="${value}" foi desligado em ${GEMINI_DEPRECATION_DATE}; usando "${replacement}". ` +
        "Atualize o .env / a configuração da Vercel para o novo ID.",
    );
    return replacement;
  }
  return value;
}

/** Modelo padrão (avançado) do sistema — estruturar evolução, documentos e métricas. */
export const GEMINI_MODEL: string = resolveConfiguredGeminiModelId(
  "GEMINI_MODEL",
  process.env.GEMINI_MODEL,
  "gemini-3.8-flash",
);

/** Modelo rápido (econômico) para tarefas leves — revisão de texto, resumos, transcrição. */
export const GEMINI_FAST_MODEL: string = resolveConfiguredGeminiModelId(
  "GEMINI_FAST_MODEL",
  process.env.GEMINI_FAST_MODEL,
  "gemini-3.5-flash-lite",
);

function requireApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não configurada. Defina a chave da API Gemini no .env para usar as features de IA."
    );
  }
  return apiKey;
}

/**
 * Retorna uma instância configurada do Gemini Pro.
 */
export function getGeminiModel(params?: Omit<ModelParams, "model">): GenerativeModel {
  const genAI = new GoogleGenerativeAI(requireApiKey());
  return genAI.getGenerativeModel({ model: GEMINI_MODEL, ...params });
}

/**
 * Retorna uma instância do Gemini Flash (mais rápido e barato)
 * para tarefas como revisão de texto e resumos clínicos.
 */
export function getGeminiFastModel(params?: Omit<ModelParams, "model">): GenerativeModel {
  const genAI = new GoogleGenerativeAI(requireApiKey());
  return genAI.getGenerativeModel({ model: GEMINI_FAST_MODEL, ...params });
}

/**
 * Monta uma cadeia de modelos sem duplicatas nem IDs desligados (inclusive os
 * que vêm do `.env`), registrando os descartados.
 */
function buildGeminiModelChain(ordered: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ordered) {
    const id = raw?.trim();
    if (!id || seen.has(id)) continue;
    if (isDeprecatedGeminiModelId(id)) {
      console.warn(
        `[Gemini] Ignorando modelo desligado "${id}" na cadeia de fallback; substituto: ` +
          DEPRECATED_GEMINI_MODEL_REPLACEMENTS[id],
      );
      continue;
    }
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Ordem de modelos para pedidos multimodais (imagem/PDF/áudio).
 * Útil quando GEMINI_MODEL é um preview indisponível para a chave ou região.
 * Sobrescrever: GEMINI_MULTIMODAL_FALLBACKS=gemini-3.5-flash-lite,gemini-3.6-flash
 */
export function getMultimodalModelCandidateIds(): string[] {
  const fromEnv =
    process.env.GEMINI_MULTIMODAL_FALLBACKS?.split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0) ?? [];
  return buildGeminiModelChain([GEMINI_MODEL, ...fromEnv, ...GEMINI_STABLE_FALLBACK_MODEL_IDS]);
}

/**
 * Áudio na evolução: econômico (mais barato/rápido e com melhor taxa de 200 em
 * áudio) primeiro; avançado só depois.
 */
export function getAudioMultimodalModelIds(): string[] {
  return buildGeminiModelChain([
    GEMINI_FAST_MODEL,
    "gemini-3.5-flash-lite",
    GEMINI_MODEL,
    "gemini-3.8-flash",
    ...getMultimodalModelCandidateIds(),
  ]);
}

/**
 * Ordem para «Gerar documento → Processar anexos»: econômico primeiro (latência
 * baixa; em Vercel Hobby o limite de duração é curto).
 * Sobrescrever: GEMINI_DOCUMENT_MERGE_MODEL=gemini-3.5-flash-lite
 */
export function getDocumentMergeVisionModelIds(): string[] {
  const custom = resolveConfiguredGeminiModelId(
    "GEMINI_DOCUMENT_MERGE_MODEL",
    process.env.GEMINI_DOCUMENT_MERGE_MODEL,
    GEMINI_FAST_MODEL,
  );
  return buildGeminiModelChain([custom, GEMINI_FAST_MODEL, ...getMultimodalModelCandidateIds()]);
}

/** 404/400 de modelo inválido ou endpoint errado — tentar próximo ID na cadeia multimodal. */
function isLikelyWrongModelOrEndpointError(err: unknown): boolean {
  if (err instanceof GoogleGenerativeAIFetchError) {
    if (err.status === 404) return true;
    if (err.status === 400) {
      const m = (err.message || "").toLowerCase();
      if (
        m.includes("model") &&
        (m.includes("not found") ||
          m.includes("invalid") ||
          m.includes("not supported") ||
          m.includes("does not exist") ||
          m.includes("was not found"))
      ) {
        return true;
      }
    }
  }
  const m = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    /model.*not found|not a valid model|invalid model|unknown model|does not exist|was not found|no matching route/i.test(
      m,
    ) && /model|gemini|generatecontent/i.test(m)
  );
}

export function isTimeoutLikeError(err: unknown): boolean {
  const m = String(err instanceof Error ? err.message : err);
  return /timeout após|timeout after|timed out|deadline exceeded|ETIMEDOUT/i.test(m);
}

/** Nome do modelo que de fato respondeu (API pode rotear para outro). */
export function geminiResponseModelLabel(
  result: GenerateContentResult,
  requestedModelId?: string,
): string {
  const response = result.response as { modelVersion?: unknown };
  const version =
    typeof response?.modelVersion === "string" && response.modelVersion.trim()
      ? response.modelVersion.trim()
      : "desconhecido";
  if (!requestedModelId) return version;
  return version === requestedModelId ? version : `${version} (solicitado: ${requestedModelId})`;
}

/**
 * Tenta `generateContentSafe` com vários IDs de modelo até um funcionar.
 * Retorna o resultado e o modelo usado (útil para logs).
 */
export async function generateContentSafeWithModelFallback(
  sharedParams: Omit<ModelParams, "model">,
  content: string | Part[],
  timeoutMs: number,
  candidateModelIds?: string[],
): Promise<{ result: GenerateContentResult; modelUsed: string; responseModel: string }> {
  const genAI = new GoogleGenerativeAI(requireApiKey());
  const ids =
    candidateModelIds && candidateModelIds.length > 0
      ? candidateModelIds
      : getMultimodalModelCandidateIds();
  let lastError: unknown;
  for (let i = 0; i < ids.length; i++) {
    const modelId = ids[i]!;
    try {
      const model = genAI.getGenerativeModel({ model: modelId, ...sharedParams });
      const result = await generateContentSafe(model, content, timeoutMs, 1);
      const responseModel = geminiResponseModelLabel(result, modelId);
      if (i > 0) {
        console.warn(
          `[Gemini] Multimodal: modelo anterior indisponível; sucesso com "${modelId}".`,
        );
      }
      console.info(`[Gemini] gerado por ${responseModel}`);
      return { result, modelUsed: modelId, responseModel };
    } catch (err) {
      lastError = err;
      const tryNext =
        i < ids.length - 1 &&
        (isLikelyWrongModelOrEndpointError(err) ||
          isTimeoutLikeError(err) ||
          isRetryableOverloadError(err));
      if (tryNext) {
        console.warn(
          `[Gemini] Modelo "${modelId}" falhou no multimodal; a tentar próximo:`,
          err instanceof Error ? err.message : err,
        );
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function generateContentOnce(
  model: GenerativeModel,
  content: string | Part[],
  timeoutMs: number,
): Promise<GenerateContentResult> {
  const parts = normalizeUserContentPartsToParts(content);
  const payload = {
    contents: [
      {
        role: "user" as const,
        parts,
      },
    ],
  };
  const pending = model.generateContent(payload);
  if (timeoutMs <= 0) return pending;
  const timeoutReject = new Promise<GenerateContentResult>((_, reject) => {
    setTimeout(() => reject(new Error(`Timeout após ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([pending, timeoutReject]);
}

/**
 * Até OVERLOAD_MAX_ATTEMPTS tentativas com backoff exponencial só para 429/503 (e mensagens equivalentes).
 */
async function generateContentWithOverloadRetries(
  model: GenerativeModel,
  content: string | Part[],
  timeoutMs: number,
): Promise<GenerateContentResult> {
  let lastError: unknown;
  for (let i = 0; i < OVERLOAD_MAX_ATTEMPTS; i++) {
    try {
      return await generateContentOnce(model, content, timeoutMs);
    } catch (err) {
      lastError = err;
      const canRetryOverload = isRetryableOverloadError(err) && i < OVERLOAD_MAX_ATTEMPTS - 1;
      if (canRetryOverload) {
        await sleep(overloadBackoffMs(i));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

/**
 * Wrapper para model.generateContent: retries agressivos com backoff para 429/503;
 * para outros erros, até `genericRetries` tentativas adicionais com espera curta (comportamento anterior).
 */
export async function generateContentSafe(
  model: GenerativeModel,
  content: string | Part[],
  timeoutMs = 60_000,
  genericRetries = 1,
): Promise<GenerateContentResult> {
  let lastError: unknown;
  for (let g = 0; g <= genericRetries; g++) {
    try {
      return await generateContentWithOverloadRetries(model, content, timeoutMs);
    } catch (err) {
      lastError = err;
      if (g < genericRetries && !isRetryableOverloadError(err)) {
        await sleep(1000 * (g + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

/**
 * Verifica se o Gemini está configurado (API key presente).
 */
export function isGeminiConfigured(): boolean {
  return typeof process.env.GEMINI_API_KEY === "string" && process.env.GEMINI_API_KEY.trim().length > 0;
}
