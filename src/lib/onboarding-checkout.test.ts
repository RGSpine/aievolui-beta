import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAwaitingPaidCheckout,
  needsBasicoCheckout,
  isPendingCheckoutPlan,
} from "./basico-plan";
import { planDisplayName, normalizePlanTier } from "./plan-tier";

describe("onboarding — desacoplar auth de assinatura", () => {
  it("PENDING força checkout mesmo com flag basicoCheckoutRequired=false", () => {
    assert.equal(isPendingCheckoutPlan("PENDING"), true);
    assert.equal(
      needsBasicoCheckout({
        plan: "PENDING",
        basicoCheckoutRequired: false,
        stripeSubscriptionId: null,
        isInfluencer: false,
      }),
      true,
    );
  });

  it("assinatura Stripe libera o produto", () => {
    assert.equal(
      needsBasicoCheckout({
        plan: "PENDING",
        basicoCheckoutRequired: true,
        stripeSubscriptionId: "sub_paid",
        isInfluencer: false,
      }),
      false,
    );
  });

  it("admin/UI não exibem PENDING como Básico ativo", () => {
    assert.equal(planDisplayName("PENDING"), "Aguardando pagamento");
    // normalizePlanTier colapsa tipagem — callers DEVEM checar PENDING antes
    assert.equal(normalizePlanTier("PENDING"), "BASICO");
    assert.equal(
      isAwaitingPaidCheckout({
        plan: "PENDING",
        basicoCheckoutRequired: true,
        stripeSubscriptionId: null,
        isInfluencer: false,
      }),
      true,
    );
  });

  it("Básico legado sem flag de checkout NÃO é tratado como PENDING", () => {
    assert.equal(
      needsBasicoCheckout({
        plan: "BASICO",
        basicoCheckoutRequired: false,
        stripeSubscriptionId: null,
        isInfluencer: false,
      }),
      false,
    );
  });
});
