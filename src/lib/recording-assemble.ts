/**
 * Remonta o áudio de uma gravação feita por chunks.
 *
 * PROBLEMA: o áudio do `MediaRecorder` (WebM/Opus, timeslice de 1 s) foi gravado
 * em N pedaços independentes — em memória, em OPFS ou em IndexedDB. Concatenar
 * os bytes funciona para WebM **somente se** os clusters forem independentes
 * (o que o MediaRecorder garante), mas pode gerar um arquivo que o decoder do
 * Gemini aceita mal.
 *
 * FALLBACK DE OURO: se o ambiente tem `AudioContext`, remontamos via
 * `decodeAudioData` + re-encode em WAV PCM 16 kHz mono. Isso normaliza qualquer
 * entrega (WebM com header duplicado, MP4 fragmentado do Safari, OGG) num único
 * arquivo canônico — e 16 kHz mono é o que o modelo de áudio realmente usa.
 *
 * Custo: WAV 16 kHz mono ≈ 1,9 MB/min. 20 min ≈ 37 MB — acima do teto de upload
 * (25 MB). Por isso a remontagem usa **8 kHz** quando a duração passa de
 * `LOW_RATE_THRESHOLD_SECONDS`; a inteligibilidade de fala em 8 kHz é suficiente
 * para transcrição literal e cabe em ~0,96 MB/min (25 min ≈ 24 MB).
 *
 * Se `decodeAudioData` falhar (codec não suportado), devolvemos a concatenação
 * crua — que é o comportamento anterior.
 */

export const WAV_BITS_PER_SAMPLE = 16;
export const WAV_DEFAULT_SAMPLE_RATE = 16_000;
export const WAV_LOW_SAMPLE_RATE = 8_000;
/** Acima disto, baixa a taxa para caber no limite de upload. */
export const LOW_RATE_THRESHOLD_SECONDS = 12 * 60;

export type AssembleOptions = {
  /** Taxa desejada; se omitida, decide por duração. */
  sampleRate?: number;
  /** Duração conhecida (s) — usada para escolher a taxa. */
  durationSec?: number;
  /** Verbose para diagnóstico. */
  onLog?: (message: string) => void;
};

export function chooseSampleRate(durationSec: number | null | undefined): number {
  if (durationSec && durationSec > LOW_RATE_THRESHOLD_SECONDS) {
    return WAV_LOW_SAMPLE_RATE;
  }
  return WAV_DEFAULT_SAMPLE_RATE;
}

/** WAV PCM 16 bits mono a partir de Float32 mono. */
export function encodeWavPcm16Mono(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = WAV_BITS_PER_SAMPLE / 8;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true); // block align
  view.setUint16(34, WAV_BITS_PER_SAMPLE, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += bytesPerSample;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Downmix de N canais para mono (média). */
function downmix(buffer: AudioBuffer): Float32Array {
  const channels = buffer.numberOfChannels;
  if (channels === 1) return buffer.getChannelData(0);
  const length = buffer.length;
  const out = new Float32Array(length);
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i += 1) {
      out[i]! += data[i]! / channels;
    }
  }
  return out;
}

type AudioContextCtor = new (options?: { sampleRate?: number }) => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export type AssembleResult = {
  blob: Blob;
  mimeType: string;
  /** Como foi produzido — vai para telemetria e log. */
  strategy: "pcm-normalized" | "raw-concat";
  sampleRate: number | null;
  durationSec: number | null;
};

/**
 * Remonta chunks num único arquivo.
 * `rawConcat` é o fallback imediato (concatenação em ordem); se o navegador
 * conseguir decodificar, devolvemos WAV normalizado.
 */
export async function assembleRecordingChunks(
  chunks: Blob[],
  mimeType: string,
  options: AssembleOptions = {},
): Promise<AssembleResult> {
  const raw = new Blob(chunks, { type: mimeType || "audio/webm" });
  const log = options.onLog ?? (() => undefined);

  const Ctor = getAudioContextCtor();
  if (!Ctor) {
    log("assemble: sem AudioContext, usando concatenação crua");
    return {
      blob: raw,
      mimeType: raw.type,
      strategy: "raw-concat",
      sampleRate: null,
      durationSec: options.durationSec ?? null,
    };
  }

  const sampleRate = options.sampleRate ?? chooseSampleRate(options.durationSec);

  let context: AudioContext | null = null;
  try {
    const arrayBuffer = await raw.arrayBuffer();
    // Decoder nativo exige um contexto; sampleRate do contexto não afeta decode.
    context = new Ctor();
    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    const mono = downmix(decoded);
    const resampled = await resampleLinear(mono, decoded.sampleRate, sampleRate);
    const wav = encodeWavPcm16Mono(resampled, sampleRate);
    log(
      `assemble: PCM normalizado ${decoded.sampleRate}Hz→${sampleRate}Hz (${(wav.size / 1048576).toFixed(1)} MB)`,
    );
    return {
      blob: wav,
      mimeType: "audio/wav",
      strategy: "pcm-normalized",
      sampleRate,
      durationSec: decoded.duration,
    };
  } catch (error) {
    log(
      `assemble: decode falhou (${error instanceof Error ? error.message : String(error)}), usando concatenação crua`,
    );
    return {
      blob: raw,
      mimeType: raw.type,
      strategy: "raw-concat",
      sampleRate: null,
      durationSec: options.durationSec ?? null,
    };
  } finally {
    try {
      await context?.close();
    } catch {
      /* ignore */
    }
  }
}

/**
 * Reamostragem linear — suficiente para fala (o modelo faz a sua própria
 * feature extraction por mel). Evita `OfflineAudioContext`, cujo suporte a
 * `sampleRate` customizado é inconsistente no Safari iOS.
 */
export function resampleLinear(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const frac = position - index;
    const a = input[index] ?? 0;
    const b = input[index + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Bytes estimados de WAV para uma duração — usado para avisar antes de gravar. */
export function estimateWavBytes(durationSec: number, sampleRate: number): number {
  return 44 + Math.round(durationSec * sampleRate) * (WAV_BITS_PER_SAMPLE / 8);
}
