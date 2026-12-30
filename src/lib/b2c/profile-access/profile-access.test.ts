import { randomBytes } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCOPES_BY_ROLE,
  normalizeScopes,
  scopesForRole,
  hasScope,
} from "./schemas";
import {
  generateProfileInviteToken,
  hashProfileInviteToken,
  profileInviteTokenMatches,
} from "./token";
import { normalizeEmail } from "./schemas";

test("token de convite é aleatório e hash não expõe o segredo", () => {
  const token = generateProfileInviteToken();
  assert.ok(token.length >= 40);
  assert.ok(!token.includes("="));

  const other = generateProfileInviteToken();
  assert.notEqual(token, other);

  const hash = hashProfileInviteToken(token);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(!hash.includes(token));
});

test("comparação de token é correta e rejeita entradas vazias", () => {
  const token = generateProfileInviteToken();
  const hash = hashProfileInviteToken(token);
  assert.equal(profileInviteTokenMatches(token, hash), true);
  assert.equal(profileInviteTokenMatches(token + "x", hash), false);
  assert.equal(profileInviteTokenMatches("", hash), false);
  assert.equal(profileInviteTokenMatches(token, null), false);
  assert.equal(profileInviteTokenMatches(null, hash), false);
});

test("normalizeEmail limpa e reduz caixa", () => {
  assert.equal(normalizeEmail("  Ana@Exemplo.COM "), "ana@exemplo.com");
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail(null), null);
});

test("escopos por papel seguem o padrão familiar", () => {
  assert.deepEqual(scopesForRole("VIEWER"), ["VIEW"]);
  assert.ok(scopesForRole("CAREGIVER").includes("LOG_JOURNAL"));
  assert.ok(scopesForRole("GUARDIAN").includes("MANAGE_MEMBERS"));
  assert.ok(!scopesForRole("CAREGIVER").includes("MANAGE_MEMBERS"));
  assert.equal(DEFAULT_SCOPES_BY_ROLE.OWNER.length, 6);
});

test("normalizeScopes deduplica, filtra inválidos e garante VIEW", () => {
  assert.deepEqual(normalizeScopes(["CHECKIN", "CHECKIN"]), ["VIEW", "CHECKIN"]);
  assert.deepEqual(normalizeScopes(["HACK", 42]), ["VIEW"]);
  assert.deepEqual(normalizeScopes(null), ["VIEW"]);
  assert.deepEqual(normalizeScopes(["VIEW"]), ["VIEW"]);
});

test("hasScope só aprova escopos concedidos", () => {
  const scopes = scopesForRole("VIEWER");
  assert.equal(hasScope(scopes, "VIEW"), true);
  assert.equal(hasScope(scopes, "INTAKE"), false);
});

test("hash de convite é determinístico (mesma entrada)", () => {
  const token = randomBytes(8).toString("hex");
  assert.equal(hashProfileInviteToken(token), hashProfileInviteToken(token));
});
