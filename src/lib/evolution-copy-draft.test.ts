import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EVOLUTION_ARTIFACTS_VERSION } from "@/lib/evolution-artifacts";
import {
  buildEvolutionCopyPreview,
  clinicalMetaFromEvolutionJson,
  ensureEvolutionCopyDraftArtifacts,
  evolutionRowToCopyDraft,
  formatEvolutionCopyDateLabel,
} from "@/lib/evolution-copy-draft";

describe("evolution-copy-draft", () => {
  it("formata data pt-BR", () => {
    const label = formatEvolutionCopyDateLabel(new Date("2026-06-15T12:00:00.000Z"));
    assert.match(label, /15\/06\/2026/);
  });

  it("trunca preview longo", () => {
    const preview = buildEvolutionCopyPreview("a".repeat(300));
    assert.ok(preview.endsWith("…"));
    assert.ok(preview.length <= 220);
  });

  it("retorna null para conteúdo e artefactos vazios", () => {
    assert.equal(
      evolutionRowToCopyDraft({
        id: "evo_1",
        date: new Date(),
        content: "   ",
      }),
      null,
    );
  });

  it("monta draft com preview e conteúdo sanitizado", () => {
    const draft = evolutionRowToCopyDraft({
      id: "evo_1",
      date: new Date("2026-06-15T12:00:00.000Z"),
      content: "Queixa principal\n\nConduta",
    });
    assert.ok(draft);
    assert.equal(draft!.evolutionId, "evo_1");
    assert.match(draft!.content, /Queixa principal/);
    assert.ok(draft!.preview.length > 0);
    assert.equal(draft!.professionalActions.v, EVOLUTION_ARTIFACTS_VERSION);
    assert.equal(draft!.professionalActions.items.length, 0);
    assert.equal(draft!.patientHandout.bullets.length, 0);
    assert.equal(draft!.medicationsAndSupplements.items.length, 0);
  });

  it("transporta Pontos de Ação e Orientações da última evolução", () => {
    const draft = evolutionRowToCopyDraft({
      id: "evo_2",
      date: new Date("2026-06-15T12:00:00.000Z"),
      content: "Evolução clínica",
      professionalActions: {
        v: 1,
        items: [
          {
            label: "Marcar retorno em 15 dias",
            type: "schedule_exam",
            priority: "high",
          },
        ],
      },
      patientHandout: {
        v: 1,
        summary: "Cuidados em casa",
        bullets: ["Gelo 15 min", "Evitar carga"],
      },
      clinicalMeta: { diagnostico: "Entorse tornozelo", anatomia: "tornozelo" },
    });
    assert.ok(draft);
    assert.equal(draft!.professionalActions.items.length, 1);
    assert.equal(draft!.professionalActions.items[0]!.label, "Marcar retorno em 15 dias");
    assert.equal(draft!.patientHandout.summary, "Cuidados em casa");
    assert.deepEqual(draft!.patientHandout.bullets, ["Gelo 15 min", "Evitar carga"]);
    assert.equal(draft!.clinicalMeta?.diagnostico, "Entorse tornozelo");
  });

  it("aceita draft só com artefactos (sem texto)", () => {
    const draft = evolutionRowToCopyDraft({
      id: "evo_3",
      date: new Date(),
      content: "",
      professionalActions: {
        v: 1,
        items: [{ label: "Solicitar relato de dor", type: "message" }],
      },
    });
    assert.ok(draft);
    assert.equal(draft!.content, "");
    assert.equal(draft!.professionalActions.items.length, 1);
  });

  it("clinicalMetaFromEvolutionJson ignora valores não-string", () => {
    assert.equal(clinicalMetaFromEvolutionJson(null), undefined);
    assert.deepEqual(clinicalMetaFromEvolutionJson({ a: "ok", b: 1 }), { a: "ok" });
  });

  it("transporta Medicamentos & Suplementos da última evolução", () => {
    const draft = evolutionRowToCopyDraft({
      id: "evo_meds",
      date: new Date("2026-06-15T12:00:00.000Z"),
      content: "Evolução clínica",
      medicationsAndSupplements: {
        v: 1,
        summary: "Em uso contínuo",
        items: [
          {
            name: "Losartana",
            kind: "medication",
            dose: "50 mg",
            frequency: "1x/dia",
            effects: "controle pressórico",
          },
        ],
      },
    });
    assert.ok(draft);
    assert.equal(draft!.medicationsAndSupplements.items.length, 1);
    assert.equal(draft!.medicationsAndSupplements.items[0]!.name, "Losartana");
    assert.equal(draft!.medicationsAndSupplements.summary, "Em uso contínuo");
  });

  it("ensureEvolutionCopyDraftArtifacts preenche artefactos ausentes", () => {
    const { professionalActions, patientHandout, medicationsAndSupplements } =
      ensureEvolutionCopyDraftArtifacts({});
    assert.equal(professionalActions.v, EVOLUTION_ARTIFACTS_VERSION);
    assert.equal(professionalActions.items.length, 0);
    assert.equal(patientHandout.bullets.length, 0);
    assert.equal(medicationsAndSupplements.items.length, 0);
  });
});
