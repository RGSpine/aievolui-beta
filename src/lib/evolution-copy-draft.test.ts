import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEvolutionCopyPreview,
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

  it("retorna null para conteúdo vazio", () => {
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
  });
});
