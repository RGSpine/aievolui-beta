/**
 * Remoto (STT gerido com separação de locutores) — opcional e desligado por padrão.
 *
 * O que muda em relação ao Gemini: aqui o serviço devolve `SPEAKER_00`,
 * `SPEAKER_01`, … por **timbre**, sem saber quem é médico. A vantagem é que dois
 * falantes com vozes distintas NUNCA se misturam — o erro clássico do modelo
 * multimodal (atribuir ao paciente a orientação do médico) desaparece na origem.
 * A desvantagem é que precisamos decidir quem é quem.
 *
 * Como decidimos, honestamente:
 *  - Heurística linguística (`buildSpeakerMap`): quem faz perguntas e instruções
 *    em 2ª pessoa é o profissional. Funciona bem na maioria das consultas.
 *  - Se a confiança é baixa, NÃO chutamos: o mapa fica `low` e o extrator é
 *    instruído a não atribuir orientação a ninguém.
 *
 * Provedores aceitos (contrato comum):
 *   STT_DIARIZATION_PROVIDER=deepgram | openai
 *   STT_DIARIZATION_API_KEY=...
 *   STT_DIARIZATION_MODEL=nova-2 | whisper-1   (opcional)
 *   STT_DIARIZATION_API_BASE=...               (opcional)
 *
 * Se qualquer uma das duas primeiras variáveis faltar, `isDiarizationConfigured()`
 * devolve false e o caminho Gemini (com `[P:]/[A:]/[?:]`) continua sendo o único.
 * Nada no produto muda silenciosamente: a transcrição registra `provider` e
 * `speakerMapConfidence` na telemetria.
 */
import { logger } from "@/lib/logger";
import type { SpeakerMap, TranscriptTurn } from "@/lib/b2c/consultation-diarization";
import {
  type DiarizationProvider,
  type DiarizedSegment,
  parseDiarizedResponse,
  segmentsToTurns,
} from "@/lib/b2c/consultation-diarization-remote-core";

export {
  type DiarizationProvider,
  type DiarizedSegment,
  parseDiarizedResponse,
  segmentsToTurns,
} from "@/lib/b2c/consultation-diarization-remote-core";

export const DIARIZATION_UNAVAILABLE_MESSAGE =
  "Diarização acústica indisponível: configure STT_DIARIZATION_PROVIDER e STT_DIARIZATION_API_KEY.";

export function getDiarizationProvider(): DiarizationProvider | null {
  const raw = process.env.STT_DIARIZATION_PROVIDER?.trim().toLowerCase();
  if (!raw) return null;
  if (raw === "deepgram" || raw === "openai") return raw;
  logger.warn("STT_DIARIZATION_PROVIDER inválido — ignorado", {
    feature: "diarization",
    value: raw,
  });
  return null;
}

export function isDiarizationConfigured(): boolean {
  return (
    getDiarizationProvider() !== null &&
    Boolean(process.env.STT_DIARIZATION_API_KEY?.trim())
  );
}

export type RemoteDiarizationResult = {
  segments: DiarizedSegment[];
  turns: TranscriptTurn[];
  speakerMap: SpeakerMap;
  provider: DiarizationProvider;
};

/**
 * Transcreve com separação acústica de locutores.
 * Retorna `null` quando não configurado ou quando o provedor falha — o chamador
 * segue com o Gemini. Falha de terceiro nunca derruba a consulta.
 */
export async function transcribeWithDiarization(
  buffer: Buffer,
  mimeType: string,
  options: { expectedSpeakers?: number; timeoutMs?: number } = {},
): Promise<RemoteDiarizationResult | null> {
  const provider = getDiarizationProvider();
  const apiKey = process.env.STT_DIARIZATION_API_KEY?.trim();
  if (!provider || !apiKey) return null;

  const base =
    process.env.STT_DIARIZATION_API_BASE?.trim() ||
    (provider === "deepgram" ? "https://api.deepgram.com/v1" : "https://api.openai.com/v1");
  const model =
    process.env.STT_DIARIZATION_MODEL?.trim() ||
    (provider === "deepgram" ? "nova-2" : "whisper-1");

  const query = new URLSearchParams({
    model,
    diarize: "true",
    punctuate: "true",
    language: "pt",
  });
  if (options.expectedSpeakers && options.expectedSpeakers >= 2) {
    query.set("speakers", String(options.expectedSpeakers));
  }

  const url =
    provider === "deepgram"
      ? `${base.replace(/\/$/, "")}/listen?${query}`
      : `${base.replace(/\/$/, "")}/audio/transcriptions`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 180_000);
  try {
    const response =
      provider === "deepgram"
        ? await fetch(url, {
            method: "POST",
            headers: {
              Authorization: `Token ${apiKey}`,
              "Content-Type": mimeType || "audio/webm",
            },
            body: new Uint8Array(buffer),
            signal: controller.signal,
          })
        : await fetch(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}` },
            body: (() => {
              const form = new FormData();
              form.set(
                "file",
                new Blob([new Uint8Array(buffer)], { type: mimeType || "audio/webm" }),
                "consulta.webm",
              );
              form.set("model", model);
              form.set("response_format", "diarized_json");
              form.set("chunking_strategy", "auto");
              return form;
            })(),
            signal: controller.signal,
          });
    if (!response.ok) {
      logger.warn("Diarização remota falhou", {
        feature: "diarization",
        provider,
        status: response.status,
      });
      return null;
    }
    const payload = await response.json();
    const segments = parseDiarizedResponse(provider, payload);
    if (segments.length === 0) return null;
    const { turns, speakerMap } = segmentsToTurns(segments, options);
    return { segments, turns, speakerMap, provider };
  } catch (error) {
    logger.warn("Diarização remota indisponível — segue com Gemini", {
      feature: "diarization",
      provider,
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}
