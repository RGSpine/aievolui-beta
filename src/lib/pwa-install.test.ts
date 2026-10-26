import test from "node:test";
import assert from "node:assert/strict";
import { shouldOfferPwaInstallOnPath } from "./pwa-install";

test("banner de instalação não cobre login nem cadastro", () => {
  assert.equal(shouldOfferPwaInstallOnPath("/paciente/login"), false);
  assert.equal(shouldOfferPwaInstallOnPath("/cadastro-paciente"), false);
  assert.equal(shouldOfferPwaInstallOnPath("/login"), false);
  assert.equal(shouldOfferPwaInstallOnPath("/paciente"), true);
  assert.equal(shouldOfferPwaInstallOnPath("/mapa-saude"), true);
});
