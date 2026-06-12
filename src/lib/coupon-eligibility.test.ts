import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canUseCheckoutCoupon } from "./coupon-eligibility";

describe("canUseCheckoutCoupon", () => {
  it("permite no cadastro e no Free", () => {
    assert.equal(canUseCheckoutCoupon("FREE"), true);
    assert.equal(canUseCheckoutCoupon("FREE", true), true);
    assert.equal(canUseCheckoutCoupon("STARTER", true), false);
  });

  it("bloqueia Starter, Pro e upgrades pagos", () => {
    assert.equal(canUseCheckoutCoupon("STARTER"), false);
    assert.equal(canUseCheckoutCoupon("PRO"), false);
  });
});
