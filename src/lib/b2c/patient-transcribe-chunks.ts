/**
 * Transcrição de consulta longa em JANELAS (map-reduce).
 *
 * Motivo: um único áudio de 40–60 min não cabe com confiança numa função
 * serverless (tempo de parede, memória e tokens de áudio). Em vez disso o
 * cliente envia o áudio inteiro e o servidor:
 *
 *   1) baixa o arquivo em memória (uma vez);
 *   2) FATIA o Blob por bytes aproximados (sem depender de ffmpeg — cada fatia
 *      de WebM/Opus já nasce decodificável porque `MediaRecorder` grava em
 *      clusters independents a cada ~1 s);
 *   3) transcreve cada fatia em paralelo limitado, com numeração de janela;
 *   4) costura a transcrição literal na ordem e remove frases repetidas na
 *      emenda (a 1 s de sobreposição do MediaRecorder não duplica clusters,
 *      mas a fala que atravessa a fronteira pode ser cortada — por isso
 *      pedimos ao modelo para não inventar continuação).
 *
 * Custo: `audioSeconds` é registrado por janela em `logGeminiUsage` com
 * `service: "b2c_intake_transcribe"`, permitindo orçamento por minuto.
 *
 * LGPD: a transcrição literal nunca é persistida nesta etapa. O texto
 * costurado segue para o extrator (`processHealthIntake`) que já aplica
 * `sanitizeText` e grounding.
 */
import type { Part } from "@google/generative-ai";
import { clinicalGenerationConfig } from "@/lib/clinical-harness";
import {
  generateContentSafeWithModelFallback,
  getAudioMultimodalModelIds,
  GEMINI_FAST_MODEL,
} from "@/lib/gemini";
import { logGeminiUsage } from "@/lib/ai-usage";
import { logger } from "@/lib/logger";
import { sanitizeText } from "@/lib/sanitize";
import {
  consolidateWindowRoles,
  diarizeTranscript,
  parseTranscriptTurns,
  serializeTranscriptTurns,
} from "@/lib/b2c/consultation-diarization";
import { transcribeWithDiarization } from "@/lib/b2c/consultation-diarization-remote";

/** Tamanho-alvo de cada janela (bytes). ~6 min de Opus ≈ 2 MB. */
const DEFAULT_WINDOW_BYTES = 2 * 1024 * 1024;

/** Acima disso não fatiamos — é uma consulta curta, transcrição única. */
const SINGLE_PASS_BYTES = 4 * 1024 * 1024;

/** Concorrência de janelas (rate limit Gemini + memória do isolate). */
const WINDOW_CONCURRENCY = 2;

/** Teto de janelas por gravação (60 min ≈ 10 janelas de 6 min). */
const MAX_WINDOWS = 16;

/** Amostra tocada antes de cada janela — permite retomar o último turno. */
const CONTINUITY_PROBE_SECONDS = 3;

/** Exportado para diagnóstico/scripts de fumaça. */
export const MAX_TRANSCRIBE_WINDOWS = MAX_WINDOWS;

export type AudioWindow = { start: number; end: number };

export type TranscribeLongConsultationInput = {
  mimeType: string;
  /** Buffer do arquivo completo. */
  buffer: Buffer;
  /** Duração informada pelo cliente (s), usada para orçamento e diagnóstico. */
  durationSec?: number | null;
  /** Número de falantes esperados (2–3). Muda o prompt de diarização. */
  expectedSpeakers?: number;
};

export type TranscribeLongConsultationResult = {
  /** Transcrição literal costurada, com marcação de papel por turno. */
  text: string;
  /** Janelas efetivamente transcritas. */
  windows: number;
  /** Bytes por janela (útil para diagnóstico de codec/taxa). */
  windowBytes: number[];
  /** Duração estimada a partir dos bytes (s) — para `AiUsageEvent`. */
  estimatedAudioSeconds: number;
  /** Janelas que falharam (o trecho ficou marcado como não transcrito). */
  failedWindows: number;
  /** Quem transcreveu: STT gerido com diarização acústica ou Gemini. */
  provider: "gemini" | "deepgram" | "openai";
  /** Confiança do mapa de falantes — `low` proíbe atribuir orientação. */
  speakerMapConfidence: "high" | "medium" | "low";
};

const TRANSCRIBE_WINDOW_SYSTEM = `
És um transcritor literal de consulta clínica. Não interpretas, não resumos, não explicas.
- Transcreve palavra por palavra, em português, exactamente o que foi dito.
- Mantém números, nomes, doses e horários como soaram.
- O que não der para entender: escreve [inaudível]. Nunca completes frase cortada.
- Marca o turno com [P:] quando falar o profissional de saúde e [A:] quando
  falar o paciente ou acompanhante. Se não conseguires distinguir, usa [?:].
- Uma linha por turno. Não acrescentes comentários nem cabeçalhos.
- Devolve apenas texto puro, sem Markdown.
`.trim();

const TRANSCRIBE_WINDOW_USER = (index: number, total: number) =>
  index === 0
    ? "Primeira parte do áudio. Transcreve do início, com turnos [P:] / [A:] / [?:]."
    : `Parte ${index + 1} de ${total} do MESMO áudio (continuação). Transcreve só o que ouvires nesta parte. Não repitas a fala anterior e não completes uma frase que ficou cortada no início.`;

/** Divide o arquivo em janelas contíguas que cobrem todos os bytes. */
export function planAudioWindows(totalBytes: number): AudioWindow[] {
  if (totalBytes <= 0) return [];
  if (totalBytes <= SINGLE_PASS_BYTES) {
    return [{ start: 0, end: totalBytes }];
  }
  const windows = Math.min(
    MAX_WINDOWS,
    Math.ceil(totalBytes / DEFAULT_WINDOW_BYTES),
  );
  const size = Math.ceil(totalBytes / windows);
  const slices: AudioWindow[] = [];
  for (let start = 0; start < totalBytes; start += size) {
    slices.push({ start, end: Math.min(start + size, totalBytes) });
  }
  return slices;
}

/**
 * Janelas de transcrição com **sonda de continuidade**.
 *
 * O problema que resolve: se a fala do médico começa nos últimos 2 s da janela 2
 * e continua na 3, a janela 3 transcreve o miolo sem contexto e o modelo rotula
 * `[A:]` — a orientação clínica muda de dono. Cada janela (menos a primeira)
 * recebe então 3 s de sobreposição com o fim da anterior. A repetição é
 * absorvida por `consolidateWindowRoles`, que funde turnos consecutivos do mesmo
 * papel e preserva o rótulo firme da janela onde a fala começou.
 */
export function planAudioWindowsWithProbe(
  totalBytes: number,
  bytesPerSecond: number | null = null,
): AudioWindow[] {
  const base = planAudioWindows(totalBytes);
  if (base.length <= 1 || !bytesPerSecond || bytesPerSecond <= 0) return base;
  const probe = Math.round(bytesPerSecond * CONTINUITY_PROBE_SECONDS);
  return base.map((window, index) =>
    index === 0
      ? window
      : { start: Math.max(0, window.start - probe), end: window.end },
  );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = cursor++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]!, i);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Estimativa de duração pelo bitrate típico de Opus em MediaRecorder. */
function estimateSecondsFromBytes(bytes: number, mimeType: string): number {
  const kbps = mimeType.includes("mp4") || mimeType.includes("m4a") ? 72 : 48;
  return Math.round((bytes * 8) / (kbps * 1000));
}

function normalizeWindowText(raw: string): string {
  return sanitizeText(raw)
    .replace(/^```[a-z]*\s*/i, "")
    .replace(/```$/, "")
    .trim();
}

async function transcribeWindow(
  buffer: Buffer,
  window: { start: number; end: number },
  mimeType: string,
  index: number,
  total: number,
  expectedSpeakers?: number,
): Promise<string> {
  const slice = buffer.subarray(window.start, window.end);
  const parts: Part[] = [];
  if (expectedSpeakers && expectedSpeakers >= 3) {
    parts.push({
      text: "Há até 3 vozes: profissional de saúde [P:], paciente [A:] e acompanhante [A:]. Distingue pelo timbre; se não conseguires, usa [?:].",
    });
  }
  parts.push({ text: TRANSCRIBE_WINDOW_USER(index, total) });
  parts.push({
    inlineData: {
      mimeType: mimeType || "audio/webm",
      data: slice.toString("base64"),
    },
  });

  const { result } = await generateContentSafeWithModelFallback(
    {
      systemInstruction: TRANSCRIBE_WINDOW_SYSTEM,
      generationConfig: clinicalGenerationConfig(),
    },
    parts,
    120_000,
    getAudioMultimodalModelIds(),
  );
  logGeminiUsage(result, {
    service: "b2c_intake_transcribe",
    model: GEMINI_FAST_MODEL,
    surface: "patient",
    meta: {
      window: index,
      totalWindows: total,
      windowBytes: slice.byteLength,
      estimatedSeconds: estimateSecondsFromBytes(slice.byteLength, mimeType),
    },
  });
  const text = result.response.text();
  return typeof text === "string" ? normalizeWindowText(text) : "";
}

/**
 * Transcreve uma consulta longa sem carregar um único prompt de 60 min.
 * Cai para transcrição única quando o arquivo é pequeno.
 *
 * ORDEM DAS ESTRATÉGIAS (de maior para menor rigor de autoria):
 *  1. STT gerido com diarização acústica (`STT_DIARIZATION_*`) — quando ligado.
 *     Devolve `SPEAKER_xx`, mapeados para `[P:]/[A:]` com checagem linguística.
 *  2. Gemini em janelas — rotula `[P:]/[A:]/[?:]` por inferência de voz.
 *  3. Gemini numa passada única — consulta curta.
 * O `provider` vai no resultado para telemetria: nunca fica ambíguo qual
 * caminho foi usado.
 */
export async function transcribeLongConsultation(
  input: TranscribeLongConsultationInput,
): Promise<TranscribeLongConsultationResult> {
  const buffer = input.buffer;
  const mimeType = input.mimeType || "audio/webm";
  const estimatedAudioSeconds =
    input.durationSec && input.durationSec > 0
      ? Math.round(input.durationSec)
      : estimateSecondsFromBytes(buffer.byteLength, mimeType);

  // ── 1. Diarização acústica remota (opt-in por env) ──
  const remote = await transcribeWithDiarization(buffer, mimeType, {
    expectedSpeakers: input.expectedSpeakers,
    timeoutMs: 180_000,
  }).catch(() => null);
  if (remote) {
    const text = serializeTranscriptTurns(remote.turns);
    logger.info("Consulta: diarização acústica usada", {
      feature: "b2c-intake-long",
      provider: remote.provider,
      segments: remote.segments.length,
      speakers: new Set(remote.segments.map((segment) => segment.speaker)).size,
      speakerMapConfidence: remote.speakerMap.confidence,
    });
    return {
      text,
      windows: 1,
      windowBytes: [buffer.byteLength],
      estimatedAudioSeconds,
      failedWindows: 0,
      provider: remote.provider,
      speakerMapConfidence: remote.speakerMap.confidence,
    };
  }

  const bytesPerSecond =
    estimatedAudioSeconds > 0 ? buffer.byteLength / estimatedAudioSeconds : null;
  const slices = planAudioWindowsWithProbe(buffer.byteLength, bytesPerSecond);
  const windowBytes = slices.map((s) => s.end - s.start);
  let failedWindows = 0;

  logger.info("Consulta longa: transcrição em janelas", {
    feature: "b2c-intake-long",
    windows: slices.length,
    bytes: buffer.byteLength,
    durationSec: input.durationSec ?? null,
  });

  const perWindow = await mapWithConcurrency(
    slices,
    WINDOW_CONCURRENCY,
    async (slice, i) => {
      try {
        const text = await transcribeWindow(
          buffer,
          slice,
          mimeType,
          i,
          slices.length,
          input.expectedSpeakers,
        );
        return parseTranscriptTurns(text);
      } catch (error) {
        // Falha de uma janela não derruba a consulta inteira: perde-se esse
        // trecho e o buraco fica VISÍVEL na transcrição final (nunca inventado).
        failedWindows += 1;
        logger.warn("Consulta longa: janela falhou", {
          feature: "b2c-intake-long",
          window: i,
          totalWindows: slices.length,
          message: error instanceof Error ? error.message : String(error),
        });
        return [
          {
            role: "?" as const,
            text: `[trecho ${i + 1} de ${slices.length} não transcrito]`,
          },
        ];
      }
    },
  );

  // Consolida: o rótulo firme de uma janela vale para os turnos incertos da
  // seguinte quando o texto parece continuação (ver `consolidateWindowRoles`).
  const consolidated = consolidateWindowRoles(perWindow);
  const report = diarizeTranscript(serializeTranscriptTurns(consolidated));

  return {
    text: serializeTranscriptTurns(report.turns),
    windows: slices.length,
    windowBytes,
    estimatedAudioSeconds,
    failedWindows,
    provider: "gemini",
    speakerMapConfidence: report.speakerMap.confidence,
  };
}
