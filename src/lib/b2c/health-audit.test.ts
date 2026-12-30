import test from "node:test";
import assert from "node:assert/strict";
import { logHealthAudit } from "./health-audit";

test("logHealthAudit grava metadados técnicos e trunca reason em 300 chars", async () => {
  const captured: Array<Record<string, unknown>> = [];
  await logHealthAudit(
    {
      patientId: "p1",
      healthProfileId: "hp1",
      action: "DATA_EXPORT",
      success: true,
      reason: "x".repeat(500),
      metadata: { consultations: 3 },
    },
    {
      create: async (data) => {
        captured.push(data as unknown as Record<string, unknown>);
        return { id: "1" };
      },
    },
  );
  assert.equal(captured.length, 1);
  const row = captured[0]!;
  assert.equal(row.patientId, "p1");
  assert.equal(row.healthProfileId, "hp1");
  assert.equal(row.action, "DATA_EXPORT");
  assert.equal(row.success, true);
  assert.equal((row.reason as string).length, 300);
});

test("logHealthAudit é best-effort: não lança quando a gravação falha", async () => {
  await assert.doesNotReject(async () => {
    await logHealthAudit(
      {
        patientId: "p1",
        action: "ACCOUNT_DELETE",
        success: true,
      },
      {
        create: async () => {
          throw new Error("db down");
        },
      },
    );
  });
});

test("logHealthAudit não grava campos clínicos extras por engano", async () => {
  const captured: Array<Record<string, unknown>> = [];
  await logHealthAudit(
    {
      patientId: "p1",
      action: "CHAT_CLEAR",
      metadata: { cleared: true },
    },
    {
      create: async (data) => {
        captured.push(data as unknown as Record<string, unknown>);
        return { id: "1" };
      },
    },
  );
  const last = captured[captured.length - 1]!;
  const keys = Object.keys(last).sort();
  assert.deepEqual(keys, [
    "action",
    "healthProfileId",
    "metadata",
    "patientId",
    "reason",
    "success",
  ]);
});
