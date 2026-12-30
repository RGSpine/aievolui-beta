import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("configuração de segurança em CI", () => {
  const ci = readFileSync(path.join(rootDir, ".github/workflows/ci.yml"), "utf8");
  const gitleaks = readFileSync(path.join(rootDir, ".gitleaks.toml"), "utf8");
  const rlsScript = readFileSync(
    path.join(rootDir, "scripts/verify-rls-deny-all.ts"),
    "utf8",
  );

  it("roda gitleaks (secret scan) no histórico", () => {
    assert.match(ci, /gitleaks\/gitleaks-action@v2/);
    assert.match(ci, /GITLEAKS_CONFIG:\s*\.gitleaks\.toml/);
    assert.match(ci, /fetch-depth:\s*0/);
  });

  it("roda npm audit de produção em nível high", () => {
    assert.match(ci, /npm audit --omit=dev --audit-level=high/);
  });

  it("sobe Postgres efêmero e valida RLS deny-all", () => {
    assert.match(ci, /image:\s*postgres:16-alpine/);
    assert.match(ci, /verify-rls-deny-all\.ts/);
  });

  it("script de RLS verifica tabelas clínicas sensíveis", () => {
    for (const t of ["Patient", "Evolution", "PatientExam", "PatientExamAccessLog"]) {
      assert.match(rlsScript, new RegExp(`"${t}"`));
    }
    assert.match(rlsScript, /SET LOCAL ROLE/);
    assert.match(rlsScript, /anon/);
    assert.match(rlsScript, /authenticated/);
  });

  it("gitleaks estende as regras padrão e tem allowlist de placeholders", () => {
    assert.match(gitleaks, /useDefault = true/);
    assert.match(gitleaks, /sua-chave-gemini/);
  });
});
