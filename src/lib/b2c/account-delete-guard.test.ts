import test from "node:test";
import assert from "node:assert/strict";
import {
  isAccountDeleteConfirmed,
  normalizeAccountEmailEmail,
} from "./account-delete-guard";

test("confirma só quando o e-mail digitado coincide (case-insensitive, trim)", () => {
  assert.equal(isAccountDeleteConfirmed("maria@x.com", "maria@x.com"), true);
  assert.equal(isAccountDeleteConfirmed("  MARIA@X.COM ", "maria@x.com"), true);
});

test("rejeita confirmação com e-mail diferente ou vazio", () => {
  assert.equal(isAccountDeleteConfirmed("outra@x.com", "maria@x.com"), false);
  assert.equal(isAccountDeleteConfirmed("", "maria@x.com"), false);
  assert.equal(isAccountDeleteConfirmed(null, "maria@x.com"), false);
  // Conta sem e-mail nunca confirma (proteção extra).
  assert.equal(isAccountDeleteConfirmed("maria@x.com", null), false);
  assert.equal(isAccountDeleteConfirmed("maria@x.com", "   "), false);
});

test("normalizeAccountEmailEmail reduz caixa e apara espaços", () => {
  assert.equal(normalizeAccountEmailEmail("  A@B.C "), "a@b.c");
  assert.equal(normalizeAccountEmailEmail(null), "");
});
