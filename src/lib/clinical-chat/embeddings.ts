/**
 * Embeddings para a busca semântica do histórico clínico.
 *
 * DECISÕES
 * - **Gemini `gemini-embedding-001`** porque a chave já existe no deploy
 *   (`GEMINI_API_KEY`) — nenhum provedor novo, nenhum secret novo.
 * - **`outputDimensionality = 512`** (Matryoshka): qualidade praticamente igual
 *   à nativa 3072 para busca em textos curtos, e 6× menos bytes no banco
 *   (2 KB por vetor). O Gemini NÃO renormaliza ao truncar — `l2Normalize` é
 *   chamado aqui, senão o cosseno mentiria.
 * - **`RETRIEVAL_DOCUMENT` vs `RETRIEVAL_QUERY`**: o modelo foi treinado com
 *   tarefas assimétricas; usar a mesma tarefa nos dois lados piora o recall.
 * - **Degradação graciosa**: sem chave, com 429 ou timeout, retorna `null`.
 *   O retrieval cai para os sinais estruturado + lexical, que já funcionam.
 *
 * NOTA DE PRIVACIDADE: o texto clínico sai para a API do Google (mesmo provedor
 * que já processa a consulta inteira no chat). Não habilitar aqui nada que não
 * passe pelo mesmo caminho do modelo de linguagem.
 */
import { logger } from "@/lib/logger";
import { logAiUsage } from "@/lib/ai-usage";
import { l2Normalize } from "@/lib/clinical-chat/history-retrieval";

export const EMBEDDING_MODEL_ID = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 512;

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta";
const MAX_INPUT_CHARS = 8_000;
const TIMEOUT_MS = 12_000;
const BATCH_SIZE = 32;

export type EmbeddingTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

function apiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : null;
}

export function isEmbeddingAvailable(): boolean {
  return apiKey() != null;
}

type BatchEmbedResponse = {
  embeddings?: Array<{ values?: number[] }>;
};

/**
 * Gera embeddings de um lote de textos. Retorna `null` no lugar de cada texto
 * que falhou — o chamador decide o que fazer (backfill pula, retrieval ignora).
 */
export async function embedTexts(
  texts: string[],
  task: EmbeddingTask,
): Promise<Array<number[] | null>> {
  if (texts.length === 0) return [];
  const key = apiKey();
  if (!key) return texts.map(() => null);

  const out: Array<number[] | null> = new Array(texts.length).fill(null);

  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    const slice = texts.slice(start, start + BATCH_SIZE);
    const requests = slice.map((text) => ({
      model: `models/${EMBEDDING_MODEL_ID}`,
      content: { parts: [{ text: text.slice(0, MAX_INPUT_CHARS) }] },
      taskType: task,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(
        `${ENDPOINT}/models/${EMBEDDING_MODEL_ID}:batchEmbedContents?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requests }),
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        logger.warn("Embedding falhou — retrieval segue sem sinal vetorial", {
          feature: "clinical-chat-retrieval",
          status: response.status,
          detail: detail.slice(0, 400),
        });
        continue;
      }
      const payload = (await response.json()) as BatchEmbedResponse;
      const embeddings = payload.embeddings ?? [];
      embeddings.forEach((item, index) => {
        const values = item?.values;
        if (Array.isArray(values) && values.length > 0) {
          out[start + index] = l2Normalize(values);
        }
      });
      logAiUsage({
        service: "retrieval_embedding",
        model: EMBEDDING_MODEL_ID,
        inputTokens: null,
        outputTokens: 0,
        totalTokens: 0,
        surface: "patient",
        meta: { task, count: slice.length, dims: EMBEDDING_DIMENSIONS },
      });
    } catch (error) {
      logger.warn("Embedding indisponível (rede/timeout)", {
        feature: "clinical-chat-retrieval",
        task,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return out;
}

export async function embedQuery(text: string): Promise<number[] | null> {
  const [embedding] = await embedTexts([text], "RETRIEVAL_QUERY");
  return embedding ?? null;
}

export async function embedDocuments(texts: string[]): Promise<Array<number[] | null>> {
  return embedTexts(texts, "RETRIEVAL_DOCUMENT");
}

/** Converte vetor (float) no literal pgvector — usado só pelo script de backfill. */
export function toPgVectorLiteral(vector: number[]): string {
  return `[${vector.map((value) => value.toFixed(6)).join(",")}]`;
}
