import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getMaxConcurrentSessionsForPlan } from "@/lib/access-session";
import { ADMIN_EMAIL } from "@/lib/plan-limits";

describe("getMaxConcurrentSessionsForPlan", () => {
  it("limita planos individuais a 1 sessão", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("PREMIUM", "outro@email.com", false), 1);
    assert.equal(getMaxConcurrentSessionsForPlan("PROFISSIONAL", null, false), 1);
    assert.equal(getMaxConcurrentSessionsForPlan("BASICO", null, false), 1);
  });

  it("concede sessões ilimitadas ao e-mail do dono da plataforma", () => {
    assert.equal(
      getMaxConcurrentSessionsForPlan("PREMIUM", ADMIN_EMAIL, false),
      Number.POSITIVE_INFINITY,
    );
    assert.equal(
      getMaxConcurrentSessionsForPlan("BASICO", ADMIN_EMAIL, false),
      Number.POSITIVE_INFINITY,
    );
  });

  it("permite múltiplas sessões em planos clínica", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("CONSULTORIO", null, false), 5);
    assert.equal(getMaxConcurrentSessionsForPlan("CLINICA", null, false), 10);
  });

  it("não aplica teto individual a NONE/PENDING/null (checkout pendente)", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("NONE", null, false), Number.POSITIVE_INFINITY);
    assert.equal(getMaxConcurrentSessionsForPlan("PENDING", null, false), Number.POSITIVE_INFINITY);
    assert.equal(getMaxConcurrentSessionsForPlan(null, null, false), Number.POSITIVE_INFINITY);
    assert.equal(getMaxConcurrentSessionsForPlan("", null, false), Number.POSITIVE_INFINITY);
  });

  it("influenciadores permanecem sem limite de dispositivos", () => {
    assert.equal(getMaxConcurrentSessionsForPlan("PREMIUM", null, true), Number.POSITIVE_INFINITY);
    assert.equal(
      getMaxConcurrentSessionsForPlan("BASICO", "parceiro@email.com", true),
      Number.POSITIVE_INFINITY,
    );
  });
});

describe("janela de concorrência", () => {
  it("usa janela curta (tempo real), não semanas", async () => {
    const mod = await import("@/lib/access-session");
    assert.equal(mod.ACCESS_SESSION_CONCURRENT_MS, 10 * 60 * 1000);
    assert.ok(mod.ACCESS_SESSION_CONCURRENT_MS < 60 * 60 * 1000);
  });
});
