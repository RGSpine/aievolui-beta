/**
 * Regressão de segurança: `resolveMemberRole` não pode escalar escopos de um
 * membro cujos escopos foram restritos explicitamente (ex.: CAREGIVER com
 * apenas ["VIEW"]) para todos os escopos do papel.
 *
 * Importa só `schemas.ts` (puro, sem `server-only`) para rodar no node:test.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasScope, resolveMemberRole, scopesForRole } from "./schemas";

test("resolveMemberRole NÃO escala CAREGIVER restrito a VIEW para todos os escopos", () => {
  const resolved = resolveMemberRole({ role: "CAREGIVER", scopes: ["VIEW"] });
  assert.equal(resolved.role, "CAREGIVER");
  assert.deepEqual(resolved.scopes, ["VIEW"]);
  assert.equal(hasScope(resolved.scopes, "CHECKIN"), false);
  assert.equal(hasScope(resolved.scopes, "LOG_JOURNAL"), false);
  assert.equal(hasScope(resolved.scopes, "INTAKE"), false);
});

test("resolveMemberRole respeita escopo único explícito", () => {
  const resolved = resolveMemberRole({ role: "CAREGIVER", scopes: ["CHECKIN"] });
  assert.deepEqual(resolved.scopes, ["VIEW", "CHECKIN"]);
  assert.equal(hasScope(resolved.scopes, "LOG_JOURNAL"), false);
});

test("resolveMemberRole usa default do papel só quando não há escopos armazenados", () => {
  assert.deepEqual(
    resolveMemberRole({ role: "CAREGIVER", scopes: null }).scopes,
    scopesForRole("CAREGIVER"),
  );
  assert.deepEqual(
    resolveMemberRole({ role: "CAREGIVER", scopes: [] }).scopes,
    scopesForRole("CAREGIVER"),
  );
});

test("resolveMemberRole descarta escopos inválidos armazenados", () => {
  const resolved = resolveMemberRole({
    role: "VIEWER",
    scopes: ["VIEW", "MANAGE_MEMBERS_HACK", 42],
  });
  assert.deepEqual(resolved.scopes, ["VIEW"]);
  assert.equal(hasScope(resolved.scopes, "MANAGE_MEMBERS"), false);
});
