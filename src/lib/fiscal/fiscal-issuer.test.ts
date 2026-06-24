import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  listIssuerMissingSteps,
  resolveIssuerReadiness,
} from "@/lib/fiscal/issuer-readiness";
import { encryptFiscalSecret, decryptFiscalSecret } from "@/lib/fiscal/secrets-crypto";
import { mapFiscalRegimeToNotaas } from "@/lib/fiscal/notaas-regime";

describe("mapFiscalRegimeToNotaas", () => {
  it("mapeia Simples para 3", () => {
    assert.equal(mapFiscalRegimeToNotaas("PJ_SIMPLES"), "3");
  });

  it("mapeia Presumido para 1", () => {
    assert.equal(mapFiscalRegimeToNotaas("PJ_PRESUMIDO"), "1");
  });
});

describe("resolveIssuerReadiness", () => {
  it("emitente completo pode emitir", () => {
    const r = resolveIssuerReadiness({
      id: "1",
      userId: "u1",
      provider: "NOTAAS",
      status: "CERTIFICATE_ACTIVE",
      externalProjectId: "proj-1",
      externalApiKeyId: "key-1",
      encryptedProjectApiKey: "enc",
      apiKeyPrefix: "ntaas_abcd",
      razaoSocial: "Clínica X",
      inscricaoMunicipal: null,
      codigoMunicipio: "3550308",
      addressLogradouro: "Rua A",
      addressNumero: "1",
      addressBairro: "Centro",
      addressCidade: "São Paulo",
      addressUf: "SP",
      addressCep: "01310100",
      certificateStatus: "ACTIVE",
      certificateValidUntil: new Date("2027-01-01"),
      certificateSubjectCn: null,
      certificateDaysUntilExp: 200,
      lastError: null,
      registeredAt: new Date(),
      certificateUploadedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    assert.equal(r.canEmit, true);
    assert.equal(r.missingSteps.length, 0);
  });

  it("sem certificado lista passos", () => {
    const missing = listIssuerMissingSteps({
      status: "PROJECT_REGISTERED",
      certificateStatus: "NONE",
      encryptedProjectApiKey: null,
      externalProjectId: "p1",
      razaoSocial: "Clínica",
      addressCidade: "SP",
      addressUf: "SP",
      addressCep: "01310100",
      codigoMunicipio: null,
    });
    assert.ok(missing.some((m) => m.includes("Certificado")));
  });
});

describe("encryptFiscalSecret", () => {
  it("round-trip", () => {
    const prev = process.env.FISCAL_SECRETS_ENCRYPTION_KEY;
    process.env.FISCAL_SECRETS_ENCRYPTION_KEY = "test-key-for-fiscal-secrets-32b";
    try {
      const enc = encryptFiscalSecret("ntaas_secret_key_value");
      const dec = decryptFiscalSecret(enc);
      assert.equal(dec, "ntaas_secret_key_value");
    } finally {
      if (prev === undefined) delete process.env.FISCAL_SECRETS_ENCRYPTION_KEY;
      else process.env.FISCAL_SECRETS_ENCRYPTION_KEY = prev;
    }
  });
});
