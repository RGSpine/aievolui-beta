/**
 * Configuração central do Google Gemini para todo o sistema EvoluAI.
 *
 * MODELO PADRÃO (Pro): gemini-3.1-pro-preview
 * MODELO RÁPIDO (Flash): gemini-2.0-flash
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
 *   - Revisão de texto (ai.ts → reviseClinicalDocumentText)
 *   - Resumo clínico (patient.ts)
 */

import {
  GoogleGenerativeAI,
  type GenerativeModel,
  type ModelParams,
  type GenerateContentResult,
  type Part,
} from "@google/generative-ai";

/** Modelo padrão (Pro) do sistema. */
export const GEMINI_MODEL: string =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.1-pro-preview";

/** Modelo rápido (Flash) para tarefas leves — revisão de texto, resumos. */
export const GEMINI_FAST_MODEL: string =
  process.env.GEMINI_FAST_MODEL?.trim() || "gemini-2.0-flash";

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
 * Wrapper de segurança para model.generateContent com timeout e retry.
 */
export async function generateContentSafe(
  model: GenerativeModel,
  content: string | Part[],
  timeoutMs = 60_000,
  retries = 1,
): Promise<GenerateContentResult> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const result = await model.generateContent({
        contents: [
          {
            role: "user",
            parts: typeof content === "string" ? [{ text: content }] : content,
          },
        ],
      });

      clearTimeout(timer);
      return result;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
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
