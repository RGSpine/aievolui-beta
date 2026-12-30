import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AI_RECORD_CONSENT_PURPOSES,
  CONSENT_PURPOSES,
  CONSENT_TEXTS,
  INTAKE_CONSENT_PURPOSES,
  MANUAL_RECORD_CONSENT_PURPOSES,
  buildConsentState,
  canRevokePurpose,
  consentTextFor,
  isConsentPurpose,
  missingAiRecordConsents,
  missingIntakeConsents,
  missingManualRecordConsents,
  type ConsentStatus,
} from "./consent-rules";

function statuses(...granted: string[]): ConsentStatus[] {
  return CONSENT_PURPOSES.map((purpose) => ({
    purpose,
    granted: granted.includes(purpose),
    grantedAt: granted.includes(purpose) ? new Date("2026-01-01") : null,
  }));
}

describe("consent-rules — textos", () => {
  it("cada finalidade tem texto próprio, sem juntar finalidades", () => {
    for (const purpose of CONSENT_PURPOSES) {
      const text = consentTextFor(purpose);
      assert.ok(text, `falta texto para ${purpose}`);
      assert.ok(text!.body.length > 40, `texto curto demais para ${purpose}`);
      // O texto não pode prometer consentir por outra finalidade.
      const others = CONSENT_PURPOSES.filter((p) => p !== purpose);
      for (const other of others) {
        assert.ok(
          !text!.body.includes(consentTextFor(other)!.title),
          `${purpose} não deve incorporar o título de ${other}`,
        );
      }
    }
  });

  it("só HEALTH_RECORD é obrigatório", () => {
    const required = CONSENT_TEXTS.filter((t) => t.required).map((t) => t.purpose);
    assert.deepEqual(required, ["HEALTH_RECORD"]);
  });
});

describe("consent-rules — buildConsentState", () => {
  it("sem linhas, nada está consentido", () => {
    const state = buildConsentState([]);
    assert.equal(state.complete, false);
    assert.deepEqual(state.missingRequired, ["HEALTH_RECORD"]);
    assert.ok(state.statuses.every((s) => !s.granted));
  });

  it("linha ativa marca a finalidade como consentida", () => {
    const state = buildConsentState([
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-01-01"), revokedAt: null },
    ]);
    assert.equal(state.complete, true);
    assert.deepEqual(state.missingRequired, []);
  });

  it("linha revogada não conta como consentida", () => {
    const state = buildConsentState([
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-01-01"), revokedAt: new Date("2026-02-01") },
    ]);
    assert.equal(state.complete, false);
  });

  it("considera a linha MAIS RECENTE de cada finalidade", () => {
    // Concedeu, revogou, concedeu de novo: vale a concessão mais recente.
    const state = buildConsentState([
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-03-01"), revokedAt: null },
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-02-01"), revokedAt: new Date("2026-02-15") },
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-01-01"), revokedAt: new Date("2026-01-20") },
    ]);
    assert.equal(state.complete, true);
  });

  it("revogou a concessão mais recente → volta a pendente", () => {
    const state = buildConsentState([
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-03-01"), revokedAt: new Date("2026-04-01") },
      { purpose: "HEALTH_RECORD", grantedAt: new Date("2026-01-01"), revokedAt: null },
    ]);
    assert.equal(state.complete, false);
  });
});

describe("consent-rules — bloqueio de intake", () => {
  it("exige HEALTH_RECORD e AI_PROCESSING", () => {
    assert.deepEqual([...INTAKE_CONSENT_PURPOSES], ["HEALTH_RECORD", "AI_PROCESSING"]);
  });

  it("bloqueia quando nada foi consentido", () => {
    assert.deepEqual(missingIntakeConsents(statuses()), ["HEALTH_RECORD", "AI_PROCESSING"]);
  });

  it("bloqueia sem AI_PROCESSING — áudio existe para ser transcrito", () => {
    assert.deepEqual(
      missingIntakeConsents(statuses("HEALTH_RECORD", "SHARE_PROFESSIONAL")),
      ["AI_PROCESSING"],
    );
  });

  it("libera com histórico + IA, mesmo sem compartilhamento", () => {
    assert.deepEqual(missingIntakeConsents(statuses("HEALTH_RECORD", "AI_PROCESSING")), []);
  });
});

describe("consent-rules — revogação", () => {
  it("permite revogar as finalidades opcionais", () => {
    assert.equal(canRevokePurpose("AI_PROCESSING"), true);
    assert.equal(canRevokePurpose("SHARE_PROFESSIONAL"), true);
  });

  it("bloqueia revogar a base do histórico", () => {
    assert.equal(canRevokePurpose("HEALTH_RECORD"), false);
  });
});

describe("consent-rules — gravação manual (sem IA)", () => {
  it("exige somente HEALTH_RECORD", () => {
    assert.deepEqual([...MANUAL_RECORD_CONSENT_PURPOSES], ["HEALTH_RECORD"]);
  });

  it("libera o modo manual para quem recusou a IA", () => {
    // Promessa do texto do consentimento: sem IA, o paciente ainda registra à mão.
    assert.deepEqual(missingManualRecordConsents(statuses("HEALTH_RECORD")), []);
  });

  it("bloqueia sem HEALTH_RECORD", () => {
    assert.deepEqual(
      missingManualRecordConsents(statuses("AI_PROCESSING", "SHARE_PROFESSIONAL")),
      ["HEALTH_RECORD"],
    );
  });
});

describe("consent-rules — gravação com IA", () => {
  it("exige HEALTH_RECORD + AI_PROCESSING", () => {
    assert.deepEqual([...AI_RECORD_CONSENT_PURPOSES], ["HEALTH_RECORD", "AI_PROCESSING"]);
  });

  it("bloqueia áudio sem consentimento de IA", () => {
    assert.deepEqual(missingAiRecordConsents(statuses("HEALTH_RECORD")), ["AI_PROCESSING"]);
  });

  it("libera com ambos", () => {
    assert.deepEqual(
      missingAiRecordConsents(statuses("HEALTH_RECORD", "AI_PROCESSING")),
      [],
    );
  });

  it("manual e IA são regras diferentes — não podem divergir por acidente", () => {
    assert.notDeepEqual(
      [...MANUAL_RECORD_CONSENT_PURPOSES],
      [...AI_RECORD_CONSENT_PURPOSES],
    );
    assert.deepEqual([...AI_RECORD_CONSENT_PURPOSES], [...INTAKE_CONSENT_PURPOSES]);
  });
});

describe("consent-rules — guarda de tipo", () => {
  it("aceita apenas finalidades conhecidas", () => {
    assert.equal(isConsentPurpose("HEALTH_RECORD"), true);
    assert.equal(isConsentPurpose("MARKETING"), false);
    assert.equal(isConsentPurpose(""), false);
  });
});
