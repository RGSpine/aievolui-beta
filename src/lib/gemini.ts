/**
 * Configuração central do Google Gemini para todo o sistema EvoluAI.
 *
 * MODELO PADRÃO: gemini-3.1-pro-preview
 * Para sobrescrever sem alterar código, defina no .env:
 *   GEMINI_MODEL=<outro-modelo>
 *
 * Este arquivo é o ÚNICO lugar onde o modelo é definido.
 * Todos os outros módulos (ai.ts, patient.ts, generate/route.ts, etc.)
 * devem importar `getGeminiModel` ou `GEMINI_MODEL` daqui.
 */

import { GoogleGenerativeAI, type GenerativeModel, type ModelParams } from "@google/generative-ai";

/** Modelo padrão do sistema. Pode ser sobrescrito via GEMINI_MODEL no .env. */
export const GEMINI_MODEL: string =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.1-pro-preview";

/**
 * Retorna uma instância configurada do Gemini para uso em Server Actions e API Routes.
 * Lança erro claro se GEMINI_API_KEY não estiver definida.
 *
 * @param params  Parâmetros adicionais do modelo (systemInstruction, tools, etc.)
 * @returns       GenerativeModel pronto para uso
 *
 * @example
 * import { getGeminiModel } from "@/lib/gemini";
 * const model = getGeminiModel({ systemInstruction: "Você é um perito..." });
 * const result = await model.generateContent([...]);
 */
export function getGeminiModel(params?: Omit<ModelParams, "model">): GenerativeModel {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não configurada. Defina a chave da API Gemini no .env para usar as features de IA."
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({ model: GEMINI_MODEL, ...params });
}

/**
 * Verifica se o Gemini está configurado (API key presente).
 * Útil para health checks e gates de funcionalidade.
 */
export function isGeminiConfigured(): boolean {
  return typeof process.env.GEMINI_API_KEY === "string" && process.env.GEMINI_API_KEY.trim().length > 0;
}
