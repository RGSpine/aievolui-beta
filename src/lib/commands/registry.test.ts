import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCommandHandlersForTests,
  getCommandHandler,
  listRegisteredIntents,
  registerCommandHandler,
} from "./registry";
import { resolveCommandIntent } from "./router";
import type { ChannelEnvelope } from "./types";

test("registry: registra e lista intents", () => {
  clearCommandHandlersForTests();
  registerCommandHandler("system.emergency_r2", async () => ({
    kind: "reply",
    text: "ok",
  }));
  assert.ok(getCommandHandler("system.emergency_r2"));
  assert.deepEqual(listRegisteredIntents(), ["system.emergency_r2"]);
  clearCommandHandlersForTests();
});

test("resolveCommandIntent: R2 de emergência no paciente", () => {
  const envelope: ChannelEnvelope = {
    channel: "app",
    messageId: "m1",
    subjectKey: "patient_1",
    subjectKind: "patient",
    text: "Estou com dor no peito e falta de ar",
    applyMode: "auto",
  };
  assert.equal(resolveCommandIntent({ envelope }), "system.emergency_r2");
});

test("resolveCommandIntent: profissional yield por léxico", () => {
  const envelope: ChannelEnvelope = {
    channel: "app",
    messageId: "m2",
    subjectKey: "user_1",
    subjectKind: "professional",
    text: "ativa a gestão inteligente com 30%",
    applyMode: "draft",
  };
  assert.equal(resolveCommandIntent({ envelope }), "b2b.yield_intake");
});

test("resolveCommandIntent: intent explícita ganha", () => {
  const envelope: ChannelEnvelope = {
    channel: "app",
    messageId: "m3",
    subjectKey: "patient_1",
    subjectKind: "patient",
    text: "oi",
    applyMode: "auto",
  };
  assert.equal(
    resolveCommandIntent({
      envelope,
      explicitIntent: "b2c.health_journal",
    }),
    "b2c.health_journal",
  );
});

test("resolveCommandIntent: áudio profissional → agenda", () => {
  const envelope: ChannelEnvelope = {
    channel: "app",
    messageId: "m4",
    subjectKey: "user_1",
    subjectKind: "professional",
    applyMode: "draft",
    media: [{ kind: "audio", mimeType: "audio/webm", data: "AAAA" }],
  };
  assert.equal(resolveCommandIntent({ envelope }), "b2b.agenda_intake");
});
