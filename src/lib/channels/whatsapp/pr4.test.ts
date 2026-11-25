import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WHATSAPP_MEDIA_MAX_BYTES,
  baseMimeType,
  guessMimeFromFileName,
  normalizeAudioMime,
  normalizeDocumentMime,
} from "@/lib/channels/whatsapp/media";
import { normalizeMediaForHandler } from "@/lib/channels/whatsapp/inbound";
import { ALLOWED_B2C_AUDIO_MIME } from "@/lib/b2c/schemas";

/**
 * Onda 2 / PR 4 — áudio e mídia.
 *
 * O caso central: áudio de voz do WhatsApp chega como
 * `audio/ogg; codecs=opus`. Sem normalização, o handler do relato recusava
 * com "Formato de áudio não suportado" — ou seja, o caso de uso mais comum
 * do canal não funcionava.
 */

test("baseMimeType: remove parâmetros e normaliza caixa", () => {
  assert.equal(baseMimeType("audio/ogg; codecs=opus"), "audio/ogg");
  assert.equal(baseMimeType("  IMAGE/JPEG ; q=1 "), "image/jpeg");
  assert.equal(baseMimeType(null), "");
  assert.equal(baseMimeType(undefined), "");
});

test("áudio de voz do WhatsApp passa na allowlist do relato", () => {
  const mime = normalizeAudioMime("audio/ogg; codecs=opus");
  assert.equal(mime, "audio/ogg");
  assert.ok(ALLOWED_B2C_AUDIO_MIME.has(mime!));
});

test("áudio: aliases do iOS e Android viram MIME suportado", () => {
  const cases: Array<[string, string]> = [
    ["audio/x-m4a", "audio/x-m4a"],
    ["audio/m4a", "audio/x-m4a"],
    ["audio/mp4; codecs=mp4a.40.2", "audio/mp4"],
    ["audio/aac", "audio/mp4"],
    ["audio/opus", "audio/ogg"],
    ["audio/oga", "audio/ogg"],
    ["audio/mp3", "audio/mpeg"],
    ["audio/x-wav", "audio/wav"],
    ["audio/3gpp", "audio/3gpp"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(normalizeAudioMime(input), expected, input);
  }
});

test("áudio: MIME não-audio retorna null", () => {
  assert.equal(normalizeAudioMime("image/jpeg"), null);
  assert.equal(normalizeAudioMime("application/pdf"), null);
  assert.equal(normalizeAudioMime(""), null);
});

test("todos os aliases de áudio caem num MIME da allowlist do app", () => {
  const aliases = [
    "audio/ogg; codecs=opus",
    "audio/oga",
    "audio/opus",
    "audio/m4a",
    "audio/mp4",
    "audio/aac",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav",
  ];
  for (const raw of aliases) {
    const mime = normalizeAudioMime(raw)!;
    assert.ok(
      ALLOWED_B2C_AUDIO_MIME.has(mime),
      `${raw} → ${mime} ficou fora da allowlist`,
    );
  }
});

test("documento: variantes de PDF", () => {
  assert.equal(normalizeDocumentMime("application/pdf"), "pdf");
  assert.equal(normalizeDocumentMime("application/pdf; charset=binary"), "pdf");
  assert.equal(normalizeDocumentMime("application/x-pdf"), "pdf");
  assert.equal(normalizeDocumentMime("image/jpeg"), "other");
  assert.equal(normalizeDocumentMime(null), "other");
});

test("mime por extensão quando a Meta omite o tipo", () => {
  assert.equal(guessMimeFromFileName("relato.ogg"), "audio/ogg");
  assert.equal(guessMimeFromFileName("Laudo.PDF"), "application/pdf");
  assert.equal(guessMimeFromFileName("foto.jpeg"), "image/jpeg");
  assert.equal(guessMimeFromFileName("sem-extensao"), null);
  assert.equal(guessMimeFromFileName(null), null);
});

test("normalizeMediaForHandler: áudio sem MIME assume ogg, não octet-stream", () => {
  assert.equal(
    normalizeMediaForHandler({ kind: "audio", mimeType: null }),
    "audio/ogg",
  );
});

test("normalizeMediaForHandler: documento sem MIME usa a extensão", () => {
  assert.equal(
    normalizeMediaForHandler({
      kind: "document",
      mimeType: null,
      fileName: "exames.pdf",
    }),
    "application/pdf",
  );
});

test("normalizeMediaForHandler: imagem desconhecida vira jpeg", () => {
  assert.equal(
    normalizeMediaForHandler({ kind: "image", mimeType: "binary/x" }),
    "image/jpeg",
  );
});

test("limite de mídia respeita o teto da Cloud API", () => {
  // A Cloud API não entrega mais que ~16 MB por mídia.
  assert.ok(WHATSAPP_MEDIA_MAX_BYTES <= 16 * 1024 * 1024);
});
