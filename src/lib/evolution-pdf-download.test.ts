import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildEvolutionPdfFileName,
  evolutionFileSlug,
  resolveEvolutionPdfFileName,
} from "@/lib/evolution-pdf-download";

describe("nome do PDF da evolução", () => {
  it("usa evolucao-<paciente>-<data>.pdf", () => {
    assert.equal(
      buildEvolutionPdfFileName("Maria Silva", new Date(2026, 9, 29, 12, 0, 0)),
      "evolucao-maria-silva-2026-10-29.pdf",
    );
  });

  it("remove acentos e caracteres inválidos", () => {
    assert.equal(evolutionFileSlug("José Antônio D'Ávila / Lima"), "jose-antonio-d-avila-lima");
  });

  it("degrada para 'paciente' quando não há nome", () => {
    assert.equal(
      buildEvolutionPdfFileName("   ", new Date(2026, 0, 5)),
      "evolucao-paciente-2026-01-05.pdf",
    );
  });

  it("aceita data em string e nunca devolve nome vazio", () => {
    const name = resolveEvolutionPdfFileName({ patientName: "Ana", date: "2026-03-01T15:00:00.000Z" });
    assert.match(name, /^evolucao-ana-\d{4}-\d{2}-\d{2}\.pdf$/);
    assert.match(resolveEvolutionPdfFileName({ patientName: "Ana", date: "inválida" }), /^evolucao-paciente\.pdf$/);
  });
});
