/**
 * Smoke test de módulos que quebraram em produção (2026-11-17 → 2026-12-09).
 *
 * Sintoma: `ReferenceError: z is not defined` ao avaliar
 * `src/app/actions/profile.ts`, derrubando `/dashboard/new-evolution`,
 * `/dashboard/profile` e `/dashboard/generate-document`.
 *
 * O build não pegou porque `next.config.ts` tinha `typescript.ignoreBuildErrors`.
 * Importar os módulos aqui executa o topo de cada arquivo — exatamente o que o
 * Runtime Node faz no servidor — e falha se qualquer `ReferenceError` voltar.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const PROFILE_EXPORTS = [
  "getMyProfile",
  "updateMyProfile",
  "updateEvolutionDeliveryPreferences",
  "uploadMyClinicLogo",
  "removeMyClinicLogo",
  "deleteMyAccount",
] as const;

describe("smoke: import de módulos críticos das páginas de dashboard", () => {
  it("src/app/actions/profile.ts carrega e exporta os actions usados pelas 3 páginas", async () => {
    const mod = (await import("@/app/actions/profile")) as Record<string, unknown>;
    for (const name of PROFILE_EXPORTS) {
      assert.equal(typeof mod[name], "function", `export ausente: ${name}`);
    }
  });

  it("ações importadas pelas páginas new-evolution e generate-document carregam", async () => {
    const [patient, billing, generate] = await Promise.all([
      import("@/app/actions/patient"),
      import("@/app/actions/billing"),
      import("@/app/actions/generate"),
    ]);
    assert.equal(typeof patient.getMyPatients, "function");
    assert.equal(typeof patient.findSimilarPatients, "function");
    assert.equal(typeof patient.getPatientNewEvolutionPrefill, "function");
    assert.equal(typeof billing.getCurrentPlan, "function");
    assert.equal(typeof billing.getMyPlanLimits, "function");
    assert.equal(typeof generate.generatePDF, "function");
  });

  it("EvolutionDeliveryPreferencesCard (card do perfil) resolve o action sem erro", async () => {
    const mod = (await import("@/components/dashboard/EvolutionDeliveryPreferencesCard")) as Record<
      string,
      unknown
    >;
    assert.ok(Object.keys(mod).length > 0);
  });
});
