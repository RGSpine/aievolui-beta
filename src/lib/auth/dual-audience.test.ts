import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOfferAudienceSwitch } from "./dual-audience";

describe("canOfferAudienceSwitch", () => {
  it("mostra a troca só com as duas contas", () => {
    assert.equal(
      canOfferAudienceSwitch({
        hasProfessionalAccount: true,
        hasPatientLogin: true,
      }),
      true,
    );
  });

  it("esconde a troca em conta só de paciente ou só de profissional", () => {
    assert.equal(
      canOfferAudienceSwitch({
        hasProfessionalAccount: false,
        hasPatientLogin: true,
      }),
      false,
    );
    assert.equal(
      canOfferAudienceSwitch({
        hasProfessionalAccount: true,
        hasPatientLogin: false,
      }),
      false,
    );
    assert.equal(
      canOfferAudienceSwitch({
        hasProfessionalAccount: false,
        hasPatientLogin: false,
      }),
      false,
    );
  });
});
