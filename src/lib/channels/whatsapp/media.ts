import { z } from "zod";

/**
 * Normalização de mídia recebida pelo WhatsApp (Onda 2, PR 4).
 *
 * A Cloud API manda MIME "sujo" e formatos que não batem 1:1 com a allowlist
 * do app:
 *  - áudios de voz chegam como `audio/ogg; codecs=opus` (→ `audio/ogg`);
 *  - iOS costuma mandar `audio/x-m4a` ou `audio/m4a`;
 *  - fotos vêm como `image/jpeg` (ok) e documentos `.pdf` como `application/pdf`.
 *
 * Sem essa normalização, um áudio de voz legítimo seria recusado pelo handler
 * do relato com "Formato de áudio não suportado".
 */

/** Tira parâmetros (`; codecs=…`), espaços e caixa. */
export function baseMimeType(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(";")[0]!.trim().toLowerCase();
}

const AUDIO_ALIASES: Record<string, string> = {
  "audio/oga": "audio/ogg",
  "audio/opus": "audio/ogg",
  "audio/m4a": "audio/x-m4a",
  "audio/aac": "audio/mp4",
  "audio/mp4a-latm": "audio/mp4",
  "audio/vnd.wave": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/mp3": "audio/mpeg",
};

/** MIME de áudio normalizado, ou `null` quando não é áudio reconhecível. */
export function normalizeAudioMime(raw: string | null | undefined): string | null {
  const base = baseMimeType(raw);
  if (!base) return null;
  const mapped = AUDIO_ALIASES[base] ?? base;
  return mapped.startsWith("audio/") ? mapped : null;
}

/** `application/pdf` e variantes → `pdf`. */
export function normalizeDocumentMime(
  raw: string | null | undefined,
): "pdf" | "other" {
  const base = baseMimeType(raw);
  if (base === "application/pdf" || base === "application/x-pdf") return "pdf";
  return "other";
}

/** Inferência por extensão do arquivo quando a Meta omite `mime_type`. */
export function guessMimeFromFileName(fileName: string | null | undefined): string | null {
  if (!fileName) return null;
  const ext = fileName.toLowerCase().slice(fileName.lastIndexOf(".") + 1);
  const byExt: Record<string, string> = {
    ogg: "audio/ogg",
    oga: "audio/ogg",
    opus: "audio/ogg",
    mp3: "audio/mpeg",
    m4a: "audio/x-m4a",
    mp4: "audio/mp4",
    wav: "audio/wav",
    webm: "audio/webm",
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    heic: "image/heic",
  };
  return byExt[ext] ?? null;
}

export const inboundMediaMetaSchema = z.object({
  mediaId: z.string().min(1).max(200),
  kind: z.enum(["audio", "image", "pdf", "file"]),
  mimeType: z.string().min(1).max(120),
  byteLength: z.number().int().positive(),
  fileName: z.string().max(260).optional(),
});

export type InboundMediaMeta = z.infer<typeof inboundMediaMetaSchema>;

/** Limite de bytes da Cloud API para mídia baixada (16 MB de conteúdo). */
export const WHATSAPP_MEDIA_MAX_BYTES = 16 * 1024 * 1024;
