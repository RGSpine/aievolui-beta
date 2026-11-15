import test from "node:test";
import assert from "node:assert/strict";
import {
  pendingActionSignaturesMatch,
  signPendingActionPayload,
} from "./pending-action-sign";

test("HMAC PendingAction: assina e verifica", () => {
  process.env.PENDING_ACTION_HMAC_SECRET = "test-hmac-secret-commands";
  const parts = {
    nonce: "abc123",
    subjectKey: "user_1",
    intent: "b2b.agenda_intake",
    expiresAtIso: "2026-11-10T12:00:00.000Z",
  };
  const signature = signPendingActionPayload(parts);
  assert.equal(signature.length, 64);
  assert.equal(pendingActionSignaturesMatch(signature, signature), true);
  assert.equal(
    pendingActionSignaturesMatch(signature, "0".repeat(64)),
    false,
  );
});

test("HMAC PendingAction: muda se o intent mudar", () => {
  process.env.PENDING_ACTION_HMAC_SECRET = "test-hmac-secret-commands";
  const base = {
    nonce: "n1",
    subjectKey: "p1",
    intent: "b2b.agenda_intake",
    expiresAtIso: "2026-11-10T12:00:00.000Z",
  };
  const sig = signPendingActionPayload(base);
  const other = signPendingActionPayload({
    ...base,
    intent: "b2b.yield_intake",
  });
  assert.notEqual(sig, other);
});
