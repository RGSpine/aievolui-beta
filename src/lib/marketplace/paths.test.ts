import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isB2bProtectedPath,
  isB2cAuthPath,
  isB2cPublicPath,
  safeMarketplaceRedirect,
} from "@/lib/marketplace/paths";

describe("marketplace paths", () => {
  it("B2C público cobre busca e cadastro do paciente", () => {
    assert.equal(isB2cPublicPath("/buscar"), true);
    assert.equal(isB2cPublicPath("/cadastro-paciente"), true);
    assert.equal(isB2cPublicPath("/reservar"), false);
    assert.equal(isB2cPublicPath("/dashboard"), false);
  });

  it("reserva B2C exige login", () => {
    assert.equal(isB2cAuthPath("/reservar"), true);
    assert.equal(isB2cAuthPath("/buscar"), false);
  });

  it("B2B protegido cobre dashboard e admin", () => {
    assert.equal(isB2bProtectedPath("/dashboard/gestao-inteligente"), true);
    assert.equal(isB2bProtectedPath("/admin"), true);
    assert.equal(isB2bProtectedPath("/buscar"), false);
  });

  it("safeMarketplaceRedirect bloqueia open redirect", () => {
    assert.equal(safeMarketplaceRedirect("/buscar"), "/buscar");
    assert.equal(safeMarketplaceRedirect("/reservar?slot=abc"), "/reservar?slot=abc");
    assert.equal(safeMarketplaceRedirect("//evil.example"), null);
    assert.equal(safeMarketplaceRedirect("https://evil.example"), null);
    assert.equal(safeMarketplaceRedirect("/dashboard"), null);
  });
});
