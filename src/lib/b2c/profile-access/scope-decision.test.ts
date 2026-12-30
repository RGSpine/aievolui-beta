import { test } from "node:test";
import assert from "node:assert/strict";
import { decideProfileScope } from "./scope-decision";
import { scopesForRole } from "./schemas";

test("sem escopo pedido e com acesso: libera", () => {
  const access = { scopes: scopesForRole("VIEWER") };
  assert.equal(decideProfileScope(undefined, access).ok, true);
  assert.equal(decideProfileScope("VIEW", access).ok, true);
});

test("sem acesso ao perfil: nega sempre (mesmo VIEW)", () => {
  assert.equal(decideProfileScope(undefined, null).ok, false);
  assert.equal(decideProfileScope("VIEW", null).ok, false);
  assert.equal(decideProfileScope("CHECKIN", null).ok, false);
});

test("VIEWER não passa em mutação (CHECKIN, LOG_JOURNAL, INTAKE...)", () => {
  const access = { scopes: scopesForRole("VIEWER") };
  for (const scope of ["CHECKIN", "LOG_JOURNAL", "INTAKE", "SHARE_PROFESSIONAL", "MANAGE_MEMBERS"] as const) {
    const decision = decideProfileScope(scope, access);
    assert.equal(decision.ok, false, `VIEWER deveria ser negado em ${scope}`);
    if (!decision.ok) assert.equal(decision.status, 403);
  }
});

test("CAREGIVER passa em CHECKIN/LOG_JOURNAL/INTAKE mas não em MANAGE_MEMBERS/SHARE_PROFESSIONAL", () => {
  const access = { scopes: scopesForRole("CAREGIVER") };
  assert.equal(decideProfileScope("CHECKIN", access).ok, true);
  assert.equal(decideProfileScope("LOG_JOURNAL", access).ok, true);
  assert.equal(decideProfileScope("INTAKE", access).ok, true);
  assert.equal(decideProfileScope("MANAGE_MEMBERS", access).ok, false);
  assert.equal(decideProfileScope("SHARE_PROFESSIONAL", access).ok, false);
});

test("GUARDIAN e OWNER passam em MANAGE_MEMBERS", () => {
  assert.equal(decideProfileScope("MANAGE_MEMBERS", { scopes: scopesForRole("GUARDIAN") }).ok, true);
  assert.equal(decideProfileScope("MANAGE_MEMBERS", { scopes: scopesForRole("OWNER") }).ok, true);
  assert.equal(decideProfileScope("SHARE_PROFESSIONAL", { scopes: scopesForRole("OWNER") }).ok, true);
});
