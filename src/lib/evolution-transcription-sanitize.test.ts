import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeTechnicalNarrative } from "@/lib/evolution-transcription-sanitize";

describe("sanitizeTechnicalNarrative", () => {
  it("remove título e bloco IDENTIFICAÇÃO antes da HMA", () => {
    const raw = `EVOLUÇÃO FISIOTERAPÊUTICA
IDENTIFICAÇÃO:
Paciente, 34 anos, sexo masculino, praticante amador de CrossFit e corrida de rua.

HISTÓRIA DA MOLÉSTIA ATUAL (HMA):
Paciente em pós-operatório de reconstrução do LCA há 12 semanas.`;

    const out = sanitizeTechnicalNarrative(raw, "Marcelo de Nogueira", "34 anos");
    assert.match(out, /HISTÓRIA DA MOLÉSTIA ATUAL/i);
    assert.doesNotMatch(out, /EVOLUÇÃO FISIOTERAPÊUTICA/i);
    assert.doesNotMatch(out, /IDENTIFICAÇÃO/i);
    assert.doesNotMatch(out, /sexo masculino/i);
    assert.doesNotMatch(out, /CrossFit/i);
  });

  it("remove linha inicial Paciente, X anos", () => {
    const out = sanitizeTechnicalNarrative(
      "Paciente, 42 anos, relata dor lombar há três semanas.",
      "Ana",
      "42 anos",
    );
    assert.match(out, /relata dor lombar/i);
    assert.doesNotMatch(out, /^Paciente,\s*42 anos/i);
  });
});
