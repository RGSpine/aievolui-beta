import test from "node:test";
import assert from "node:assert/strict";
import { isUnconfirmedEmailError } from "./email-confirmation";

test("isUnconfirmedEmailError reconhece a recusa do Supabase", () => {
  assert.equal(isUnconfirmedEmailError("Email not confirmed"), true);
  assert.equal(isUnconfirmedEmailError("email not confirmed"), true);
  assert.equal(isUnconfirmedEmailError("Invalid login credentials"), false);
});
