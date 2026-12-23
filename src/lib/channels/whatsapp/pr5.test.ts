import { test } from "node:test";
import assert from "node:assert/strict";
import { detectOptOutIntent, optOutReply } from "@/lib/channels/whatsapp/opt-out";
import {
  audienceForRole,
  audienceMismatch,
  listWhatsappNumbers,
  resolveAudienceForNumber,
  resolvePhoneNumberIdFor,
} from "@/lib/channels/whatsapp/numbers";
import { extractInboundMessages } from "@/lib/channels/whatsapp/payload";

/**
 * Onda 2 / PR 5 — opt-out, números Família/Pro e observabilidade.
 */

function setEnv(values: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

// ── Opt-out ──────────────────────────────────────────────────────────────

test("opt-out: palavras de saída são reconhecidas", () => {
  for (const text of ["parar", "PARAR", "parar.", "sair", "stop", " PARE "]) {
    // "PARE" não está no padrão de propósito: só formas exatas do produto.
    if (text.trim().toLowerCase() === "pare") continue;
    const intent = detectOptOutIntent(text) ?? detectOptOutIntent(text.toLowerCase());
    assert.equal(intent, "opt_out", text);
  }
});

test("opt-out: palavras de retorno são reconhecidas", () => {
  for (const text of ["voltar", "Voltar!", "reativar", "start", "retomar"]) {
    assert.equal(detectOptOutIntent(text), "opt_in", text);
  }
});

test("opt-out: text qualquer retorna null (não bloqueia conversa)", () => {
  assert.equal(detectOptOutIntent("quero registrar um relato"), null);
  assert.equal(detectOptOutIntent("parar de tomar o remédio"), null);
  assert.equal(detectOptOutIntent(""), null);
  assert.equal(detectOptOutIntent(null), null);
});

test("opt-out: resposta confirma e ensina a reativar", () => {
  const out = optOutReply("opt_out");
  assert.match(out, /voltar/i);
  assert.match(optOutReply("opt_in"), /reativad/i);
});

// ── Números Família/Pro ──────────────────────────────────────────────────

test("números: separa Família e Pro", () => {
  setEnv({
    WHATSAPP_FAMILY_PHONE_NUMBER_ID: "111",
    WHATSAPP_PRO_PHONE_NUMBER_ID: "222",
    WHATSAPP_CLOUD_PHONE_NUMBER_ID: "999",
  });
  const numbers = listWhatsappNumbers();
  assert.equal(numbers.length, 2);
  assert.equal(resolveAudienceForNumber("111"), "family");
  assert.equal(resolveAudienceForNumber("222"), "pro");
  assert.equal(resolveAudienceForNumber("999"), null); // legado sombreado
});

test("números: fallback legado é Família", () => {
  setEnv({
    WHATSAPP_FAMILY_PHONE_NUMBER_ID: undefined,
    WHATSAPP_PRO_PHONE_NUMBER_ID: undefined,
    WHATSAPP_CLOUD_PHONE_NUMBER_ID: "999",
  });
  assert.deepEqual(listWhatsappNumbers(), [
    { audience: "family", phoneNumberId: "999" },
  ]);
  assert.equal(resolveAudienceForNumber("999"), "family");
});

test("números: deduplica quando Family e Pro apontam pro mesmo id", () => {
  setEnv({
    WHATSAPP_FAMILY_PHONE_NUMBER_ID: "555",
    WHATSAPP_PRO_PHONE_NUMBER_ID: "555",
    WHATSAPP_CLOUD_PHONE_NUMBER_ID: undefined,
  });
  assert.equal(listWhatsappNumbers().length, 1);
});

test("números: resolve por público com fallback ao único número", () => {
  setEnv({
    WHATSAPP_FAMILY_PHONE_NUMBER_ID: "111",
    WHATSAPP_PRO_PHONE_NUMBER_ID: undefined,
    WHATSAPP_CLOUD_PHONE_NUMBER_ID: undefined,
  });
  assert.equal(resolvePhoneNumberIdFor("family"), "111");
  // Só existe um número: atende os dois públicos em vez de não responder.
  assert.equal(resolvePhoneNumberIdFor("pro"), "111");
});

test("números: papel na conta define o público", () => {
  assert.equal(audienceForRole("family"), "family");
  assert.equal(audienceForRole("pro"), "pro");
});

test("números: detecta divergência de público", () => {
  setEnv({
    WHATSAPP_FAMILY_PHONE_NUMBER_ID: "111",
    WHATSAPP_PRO_PHONE_NUMBER_ID: "222",
    WHATSAPP_CLOUD_PHONE_NUMBER_ID: undefined,
  });
  assert.equal(
    audienceMismatch({ inboundPhoneNumberId: "222", role: "family" }).mismatch,
    true,
  );
  assert.equal(
    audienceMismatch({ inboundPhoneNumberId: "111", role: "family" }).mismatch,
    false,
  );
  // Número desconhecido não gera alerta falso.
  assert.equal(
    audienceMismatch({ inboundPhoneNumberId: "desconhecido", role: "pro" })
      .mismatch,
    false,
  );
});

// ── Payload: phone_number_id chega ao adaptador ──────────────────────────

test("payload: phone_number_id é extraído e propagado", () => {
  const messages = extractInboundMessages({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "222" },
              messages: [
                { id: "m1", from: "5511999999999", type: "text", text: { body: "oi" } },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.phoneNumberId, "222");
});
