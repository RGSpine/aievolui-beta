/**
 * Configuração central do Google Gemini para todo o sistema EvoluAI.
 *
 * MODELO PADRÃO (Pro): gemini-3.1-pro-preview
 * MODELO RÁPIDO (Flash): gemini-2.5-flash
 *
 * Para sobrescrever sem alterar código, defina no .env:
 *   GEMINI_MODEL=<outro-modelo>
 *   GEMINI_FAST_MODEL=<outro-modelo-flash>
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
 *   - Revisão só texto na geração de documentos (generated-documents.ts → reviseClinicalDocumentDraft, sem modelos anexos)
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

function isRetryableOverloadError(err: unknown): boolean {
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

/** Modelo padrão (Pro) do sistema. */
export const GEMINI_MODEL: string =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.1-pro-preview";

/** Modelo rápido (Flash) para tarefas leves — revisão de texto, resumos. */
export const GEMINI_FAST_MODEL: string =
  process.env.GEMINI_FAST_MODEL?.trim() || "gemini-2.5-flash";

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

async function generateContentOnce(
  model: GenerativeModel,
  content: string | Part[],
  timeoutMs: number,
): Promise<GenerateContentResult> {
  const payload = {
    contents: [
      {
        role: "user" as const,
        parts: typeof content === "string" ? [{ text: content }] : content,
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
