import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PENDING_ACTION_BUTTON_ACTIONS,
  buildPendingActionButtons,
  parsePendingActionReplyId,
} from "@/lib/commands/pending-action-buttons";
import { extractInboundMessages } from "@/lib/channels/whatsapp/payload";
import { whatsappChannelRenderer } from "@/lib/channels/whatsapp/renderer";

/**
 * Onda 2 / PR 2 — botões Confirmar / Ajustar / Descartar.
 *
 * Testamos o parsing e a superfície pública sem tocar no banco; a
 * aplicação (confirmPendingAction + apply) é coberta pelo fluxo B2B/B2C
 * nos testes de integração existentes.
 */

test("replyId: confirm extrai nonce", () => {
  assert.deepEqual(parsePendingActionReplyId("confirm:abc123"), {
    action: "confirm",
    nonce: "abc123",
  });
});

test("replyId: adjust e discard são reconhecidos", () => {
  assert.equal(parsePendingActionReplyId("adjust:n1")?.action, "adjust");
  assert.equal(parsePendingActionReplyId("discard:n2")?.action, "discard");
});

test("replyId: case-insensitive na ação, nonce preservado", () => {
  assert.deepEqual(parsePendingActionReplyId("CONFIRM:AbC"), {
    action: "confirm",
    nonce: "AbC",
  });
});

test("replyId: inválidos retornam null", () => {
  const invalid = [
    null,
    undefined,
    "",
    "confirm",
    "confirm:",
    ":abc",
    "unknown:abc",
    "confirm: ",
    `confirm:${"a".repeat(200)}`,
  ];
  for (const value of invalid) {
    assert.equal(parsePendingActionReplyId(value), null, `deveria rejeitar ${value}`);
  }
});

test("replyId: só as três ações suportadas", () => {
  assert.deepEqual([...PENDING_ACTION_BUTTON_ACTIONS], [
    "confirm",
    "adjust",
    "discard",
  ]);
});

test("botões do rascunho batem com o parser", () => {
  const buttons = buildPendingActionButtons("nonce42");
  assert.equal(buttons.length, 3);
  for (const button of buttons) {
    assert.deepEqual(parsePendingActionReplyId(button.id), {
      action: button.id.split(":")[0],
      nonce: "nonce42",
    });
  }
});

test("renderer: rascunho pede confirmação e traz botões", async () => {
  const rendered = await whatsappChannelRenderer.render({
    kind: "draft",
    text: "*Guardar este relato no mapa?*",
    pendingActionId: "pa_1",
    nonce: "n9",
    expiresAt: new Date().toISOString(),
  });
  assert.equal(rendered.format, "whatsapp_text");
  if (rendered.format !== "whatsapp_text") return;
  assert.match(rendered.text, /Confirmar/);
  const ids = (rendered.buttons ?? []).map((b) => b.id);
  assert.deepEqual(ids, ["confirm:n9", "adjust:n9", "discard:n9"]);
});

test("payload: clique em botão vira mensagem com replyId", () => {
  const messages = extractInboundMessages({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "waba",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              messages: [
                {
                  id: "wamid.1",
                  from: "5511999999999",
                  type: "interactive",
                  interactive: {
                    button_reply: { id: "confirm:abc123", title: "Confirmar" },
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.replyId, "confirm:abc123");
  assert.deepEqual(parsePendingActionReplyId(messages[0]?.replyId), {
    action: "confirm",
    nonce: "abc123",
  });
});
