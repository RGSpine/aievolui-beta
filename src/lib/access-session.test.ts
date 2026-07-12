import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getMaxConcurrentSessionsForPlan } from "@/lib/access-session";
import { ADMIN_EMAIL } from "@/lib/plan-limits";

describe("getMaxConcurrentSessionsForPlan", () => {
  it("limita planos individuais a 1 sessão (incluindo dono da plataforma)", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("PREMIUM", ADMIN_EMAIL, false), 1);
    assert.equal(getMaxConcurrentSessionsForPlan("PROFISSIONAL", ADMIN_EMAIL, false), 1);
    assert.equal(getMaxConcurrentSessionsForPlan("BASICO", ADMIN_EMAIL, false), 1);
    assert.equal(getMaxConcurrentSessionsForPlan("PREMIUM", "outro@email.com", false), 1);
  });

  it("não concede sessões ilimitadas ao e-mail do dono", () => {
    const max = getMaxConcurrentSessionsForPlan("PREMIUM", ADMIN_EMAIL, false);
    assert.ok(Number.isFinite(max));
    assert.equal(max, 1);
  });

  it("permite múltiplas sessões em planos clínica", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("CONSULTORIO", null, false), 3);
    assert.equal(getMaxConcurrentSessionsForPlan("CLINICA", null, false), 6);
    assert.equal(getMaxConcurrentSessionsForPlan("CLINICA", ADMIN_EMAIL, false), 6);
  });

  it("influenciadores permanecem sem limite de dispositivos", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("PREMIUM", null, true), Number.POSITIVE_INFINITY);
    assert.equal(
      getMaxConcurrentSessionsForPlan("BASICO", ADMIN_EMAIL, true),
      Number.POSITIVE_INFINITY,
    );
  });
});
