import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLegacyFreeGraceExpired,
  shouldShowLegacyFreeSunsetBanner,
  type LegacyFreeMigrationUser,
} from "./basico-plan";

function legacyUser(
  overrides: Partial<LegacyFreeMigrationUser> = {},
): LegacyFreeMigrationUser {
  return {
    plan: "BASICO",
    stripeSubscriptionId: null,
    isInfluencer: false,
    basicoCheckoutRequired: false,
    legacyFreeSunsetNoticeSentAt: null,
    legacyFreeSunsetEndsAt: null,
    ...overrides,
  };
}

describe("legacy free sunset banner", () => {
  it("mostra banner para free legado sem e-mail enviado", () => {
    assert.equal(shouldShowLegacyFreeSunsetBanner(legacyUser()), true);
  });

  it("mostra banner durante a janela de graça", () => {
    const endsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    assert.equal(
      shouldShowLegacyFreeSunsetBanner(
        legacyUser({
          legacyFreeSunsetNoticeSentAt: new Date(),
          legacyFreeSunsetEndsAt: endsAt,
        }),
      ),
      true,
    );
  });

  it("não mostra banner após expirar a graça", () => {
    const endsAt = new Date(Date.now() - 60_000);
    assert.equal(
      shouldShowLegacyFreeSunsetBanner(
        legacyUser({
          legacyFreeSunsetNoticeSentAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
          legacyFreeSunsetEndsAt: endsAt,
        }),
      ),
      false,
    );
    assert.equal(
      isLegacyFreeGraceExpired(
        legacyUser({
          legacyFreeSunsetNoticeSentAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
          legacyFreeSunsetEndsAt: endsAt,
        }),
      ),
      true,
    );
  });

  it("não mostra para assinante Stripe ou influencer", () => {
    assert.equal(
      shouldShowLegacyFreeSunsetBanner(legacyUser({ stripeSubscriptionId: "sub_x" })),
      false,
    );
    assert.equal(shouldShowLegacyFreeSunsetBanner(legacyUser({ isInfluencer: true })), false);
  });
});
