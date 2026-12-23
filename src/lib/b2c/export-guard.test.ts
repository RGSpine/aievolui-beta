import test from "node:test";
import assert from "node:assert/strict";
import { canExportProfile } from "./export-guard";

test("só o titular (owner) pode exportar o perfil", () => {
  assert.equal(canExportProfile({ isOwner: true }), true);
});

test("membro não-titular (ex.: VIEW/CAREGIVER) não pode exportar", () => {
  assert.equal(canExportProfile({ isOwner: false }), false);
});

test("sem acesso ao perfil não pode exportar", () => {
  assert.equal(canExportProfile(null), false);
  assert.equal(canExportProfile(undefined), false);
  assert.equal(canExportProfile({}), false);
});
