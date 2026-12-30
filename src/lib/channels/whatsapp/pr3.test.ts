import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * Onda 2 / PR 3 — entrega pela Cloud API.
 *
 * Sem `WHATSAPP_CLOUD_*` no ambiente, o envio degrada para `{ sent: false }`
 * em vez de fazer fetch — é exatamente esse contrato que aparece no webhook.
 * A janela de 24h também degrada para "aberta" sem Redis.
 */

function clearEnv() {
  delete process.env.WHATSAPP_CLOUD_ACCESS_TOKEN;
  delete process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
}

test("cloud-api: sem env devolve sent=false e não lança", async () => {
  clearEnv();
  const { sendWhatsappText, sendWhatsappButtons, downloadWhatsappMedia } =
    await import("@/lib/channels/whatsapp/cloud-api");

  const text = await sendWhatsappText({ to: "+5511999999999", body: "oi" });
  assert.equal(text.sent, false);
  if (!text.sent) assert.match(text.reason, /não configurada/i);

  const buttons = await sendWhatsappButtons({
    to: "+5511999999999",
    body: "Confirma?",
    buttons: [{ id: "confirm:abc", title: "Confirmar" }],
  });
  assert.equal(buttons.sent, false);

  assert.equal(await downloadWhatsappMedia({ mediaId: "123" }), null);
});

test("cloud-api: texto vazio não chega na Meta", async () => {
  clearEnv();
  const { sendWhatsappText } = await import("@/lib/channels/whatsapp/cloud-api");
  const out = await sendWhatsappText({ to: "+5511999999999", body: "   " });
  assert.equal(out.sent, false);
  if (!out.sent) assert.match(out.reason, /vazia/i);
});

test("janela 24h: sem Redis assume aberta (não bloqueia entrega)", async () => {
  clearEnv();
  const { getCustomerWindowStatus } = await import(
    "@/lib/channels/whatsapp/window"
  );
  const status = await getCustomerWindowStatus("+5511999999999");
  assert.equal(status.open, true);
});

test("janela 24h: constante é 24h", async () => {
  const { WHATSAPP_CUSTOMER_WINDOW_MS } = await import(
    "@/lib/channels/whatsapp/window"
  );
  assert.equal(WHATSAPP_CUSTOMER_WINDOW_MS, 24 * 60 * 60 * 1000);
});

test("delivery: renderiza draft com botões", async () => {
  const { renderForWhatsapp } = await import(
    "@/lib/channels/whatsapp/delivery"
  );
  const reply = await renderForWhatsapp({
    kind: "draft",
    text: "*Guardar relato?*",
    pendingActionId: "pa",
    nonce: "n1",
    expiresAt: new Date().toISOString(),
  });
  assert.match(reply.text, /Confirmar/);
  assert.equal(reply.buttons?.length, 3);
  assert.equal(reply.buttons?.[0]?.id, "confirm:n1");
});

test("delivery: entrega degrada com sent=false sem env", async () => {
  clearEnv();
  const { deliverRenderedReply } = await import(
    "@/lib/channels/whatsapp/delivery"
  );
  const out = await deliverRenderedReply({
    to: "+5511999999999",
    reply: { text: "Olá", buttons: null },
  });
  assert.equal(out.delivered, false);
});

test("delivery: resposta vazia não é enviada", async () => {
  clearEnv();
  const { deliverRenderedReply } = await import(
    "@/lib/channels/whatsapp/delivery"
  );
  const out = await deliverRenderedReply({
    to: "+5511999999999",
    reply: { text: "   ", buttons: null },
  });
  assert.equal(out.delivered, false);
});
