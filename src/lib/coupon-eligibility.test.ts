import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canUseCheckoutCoupon } from "./coupon-eligibility";

describe("canUseCheckoutCoupon", () => {
  it("permite no cadastro e no Free", () => {
    assert.equal(canUseCheckoutCoupon("BASICO"), true);
    assert.equal(canUseCheckoutCoupon("BASICO", true), true);
    assert.equal(canUseCheckoutCoupon("PROFISSIONAL", true), false);
  });

  it("bloqueia Starter, Pro e upgrades pagos", () => {
    assert.equal(canUseCheckoutCoupon("PROFISSIONAL"), false);
    assert.equal(canUseCheckoutCoupon("PREMIUM"), false);
  });
});
