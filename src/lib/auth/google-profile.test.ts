import test from "node:test";
import assert from "node:assert/strict";
import {
  googleDisplayName,
  isProfessionalProfileComplete,
} from "./google-profile";

test("isProfessionalProfileComplete exige conselho exceto Estudante", () => {
  assert.equal(
    isProfessionalProfileComplete({
      profession: "Fisioterapeuta",
      councilType: "CREFITO",
      councilNumber: "123",
    }),
    true,
  );
  assert.equal(
    isProfessionalProfileComplete({
      profession: "Fisioterapeuta",
      councilType: "CREFITO",
      councilNumber: "",
    }),
    false,
  );
  assert.equal(
    isProfessionalProfileComplete({
      profession: "Estudante",
      councilType: "N/A",
      councilNumber: "",
    }),
    true,
  );
});

test("googleDisplayName lê metadados do Google", () => {
  assert.equal(googleDisplayName({ full_name: "Roberto Guanaes" }), "Roberto Guanaes");
  assert.equal(googleDisplayName({ name: "Ana" }), "Ana");
});
