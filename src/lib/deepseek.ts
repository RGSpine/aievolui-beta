/**
 * DeepSeek (API OpenAI-compatível) — fallback de texto quando o Gemini falha.
 * Não suporta áudio nativo: usar após transcrição via Gemini Flash ou texto existente.
 *
 * Env:
 *   DEEPSEEK_API_KEY
 *   DEEPSEEK_MODEL=deepseek-v4-flash  (ou deepseek-chat)
 *   DEEPSEEK_API_BASE=https://api.deepseek.com/v1  (opcional)
 */

const DEFAULT_BASE = "https://api.deepseek.com/v1";
const DEFAULT_MODEL = "deepseek-v4-flash";

export function isDeepSeekConfigured(): boolean {
  return (
    typeof process.env.DEEPSEEK_API_KEY === "string" &&
    process.env.DEEPSEEK_API_KEY.trim().length > 0
  );
}

function requireDeepSeekKey(): string {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key) {
    throw new Error("DEEPSEEK_API_KEY não configurada.");
  }
  return key;
}

export function getDeepSeekModel(): string {
  return process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL;
}

export type DeepSeekChatOptions = {
  systemInstruction?: string;
  userPrompt: string;
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
};

/**
 * Chat completion (texto). Compatível com API OpenAI v1.
 */
export async function generateTextWithDeepSeek(
  options: DeepSeekChatOptions,
): Promise<string> {
  const apiKey = requireDeepSeekKey();
  const base = process.env.DEEPSEEK_API_BASE?.trim() || DEFAULT_BASE;
  const url = `${base.replace(/\/$/, "")}/chat/completions`;
  const timeoutMs = options.timeoutMs ?? 120_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (options.systemInstruction?.trim()) {
      messages.push({ role: "system", content: options.systemInstruction.trim() });
    }
    messages.push({ role: "user", content: options.userPrompt });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: getDeepSeekModel(),
        messages,
        max_tokens: options.maxTokens ?? 8192,
        temperature: options.temperature ?? 0.2,
      }),
      signal: controller.signal,
    });

    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      choices?: Array<{ message?: { content?: string } }>;
    };

    if (!res.ok) {
      const detail =
        typeof body.error?.message === "string"
          ? body.error.message
          : `HTTP ${res.status}`;
      throw new Error(`[DeepSeek ${res.status}] ${detail}`);
    }

    const text = body.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("DeepSeek devolveu resposta vazia.");
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}
