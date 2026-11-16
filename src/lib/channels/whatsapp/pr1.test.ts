import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeWhatsAppSignature,
  hashPhone,
  normalizePhoneE164,
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature,
} from "./signature";
import { extractInboundMessages } from "./payload";
import {
  generateLinkCode,
  hashLinkCode,
  LINK_CODE_TTL_MS,
  normalizeLinkCode,
} from "./link-code";

const SECRET = "test-app-secret";

test("assinatura: HMAC válido é aceito", () => {
  const body = '{"entry":[]}';
  const signature = computeWhatsAppSignature(body, SECRET);
  assert.equal(
    verifyWhatsAppSignature({
      rawBody: body,
      signatureHeader: signature,
      appSecret: SECRET,
      nodeEnv: "production",
    }),
    true,
  );
});

test("assinatura: corpo alterado é rejeitado", () => {
  const signature = computeWhatsAppSignature('{"entry":[]}', SECRET);
  assert.equal(
    verifyWhatsAppSignature({
      rawBody: '{"entry":[1]}',
      signatureHeader: signature,
      appSecret: SECRET,
      nodeEnv: "production",
    }),
    false,
  );
});

test("assinatura: sem header é rejeitada em produção", () => {
  assert.equal(
    verifyWhatsAppSignature({
      rawBody: "{}",
      signatureHeader: null,
      appSecret: SECRET,
      nodeEnv: "production",
    }),
    false,
  );
});

test("assinatura: secreto ausente falha em produção e libera em dev", () => {
  assert.equal(
    verifyWhatsAppSignature({
      rawBody: "{}",
      signatureHeader: null,
      appSecret: undefined,
      nodeEnv: "production",
    }),
    false,
  );
  assert.equal(
    verifyWhatsAppSignature({
      rawBody: "{}",
      signatureHeader: null,
      appSecret: undefined,
      nodeEnv: "development",
    }),
    true,
  );
});

test("challenge: verify token correto e modo subscribe", () => {
  assert.equal(
    verifyWhatsAppChallenge({
      mode: "subscribe",
      token: "abc123",
      verifyToken: "abc123",
    }),
    true,
  );
  assert.equal(
    verifyWhatsAppChallenge({
      mode: "subscribe",
      token: "abc124",
      verifyToken: "abc123",
    }),
    false,
  );
  assert.equal(
    verifyWhatsAppChallenge({
      mode: "unsubscribe",
      token: "abc123",
      verifyToken: "abc123",
    }),
    false,
  );
});

test("telefone: normaliza para E.164 sem +", () => {
  assert.equal(normalizePhoneE164("+55 (16) 99999-9999"), "5516999999999");
  assert.equal(normalizePhoneE164("123"), null);
});

test("telefone: hash é estável e não expõe o número", () => {
  const a = hashPhone("5516999999999");
  const b = hashPhone("5516999999999");
  assert.equal(a, b);
  assert.equal(a.length, 64);
  assert.ok(!a.includes("5516999999999"));
});

const payloadFixture = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "waba-1",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: { phone_number_id: "123" },
            contacts: [{ wa_id: "5516999999999" }],
            messages: [
              {
                id: "wamid.A",
                from: "5516999999999",
                timestamp: "1700000000",
                type: "text",
                text: { body: "quais minhas próximas vacinas?" },
              },
              {
                id: "wamid.B",
                from: "5516999999999",
                timestamp: "1700000001",
                type: "audio",
                audio: { id: "media-1", mime_type: "audio/ogg" },
              },
              {
                id: "wamid.C",
                from: "5516999999999",
                type: "interactive",
                interactive: {
                  button_reply: { id: "confirm:nonce-1", title: "Confirmar" },
                },
              },
            ],
          },
        },
      ],
    },
  ],
};

test("payload: extrai texto, áudio e botão", () => {
  const messages = extractInboundMessages(payloadFixture);
  assert.equal(messages.length, 3);
  assert.deepEqual(messages[0].content, {
    kind: "text",
    body: "quais minhas próximas vacinas?",
  });
  assert.deepEqual(messages[1].content, {
    kind: "audio",
    id: "media-1",
    mimeType: "audio/ogg",
    fileName: undefined,
  });
  assert.equal(messages[2].replyId, "confirm:nonce-1");
});

test("payload: statuses e reações são ignorados", () => {
  const messages = extractInboundMessages({
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [{ id: "x", status: "delivered" }],
            },
          },
        ],
      },
    ],
  });
  assert.equal(messages.length, 0);
});

test("payload: corpo inválido devolve []", () => {
  assert.deepEqual(extractInboundMessages("não é json"), []);
  assert.deepEqual(extractInboundMessages(null), []);
});

test("código de vínculo: formato e normalização", () => {
  const code = generateLinkCode();
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(normalizeLinkCode(code.toLowerCase()), code);
  assert.equal(normalizeLinkCode(code.replace("-", "")), code);
  assert.equal(normalizeLinkCode("ABCD-123"), null);
});

test("código de vínculo: hash não é reversível e independe de formato", () => {
  const code = generateLinkCode();
  const a = hashLinkCode(code);
  const b = hashLinkCode(normalizeLinkCode(code.replace("-", " ")) ?? code);
  assert.equal(a, b);
  assert.ok(!a.includes(code.replace("-", "")));
});

test("código de vínculo: TTL é de 10 minutos", () => {
  assert.equal(LINK_CODE_TTL_MS, 10 * 60 * 1000);
});
