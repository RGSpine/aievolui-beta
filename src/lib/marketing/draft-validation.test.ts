import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateDraft, type DraftInput } from "@/lib/marketing/draft-validation";

const base: DraftInput = {
  format: "SINGLE_IMAGE",
  objective: "CONVERSION_B2C",
  caption:
    "Saiu da consulta e a memória já falhou? Comece em aievolui.com.br/paciente\n#AIEvolui #MapaDeSaude #Saude #Consulta #WhatsApp",
  carouselItems: 0,
};

describe("validateDraft", () => {
  it("aceita rascunho B2C bem formado", () => {
    const result = validateDraft(base);
    assert.equal(result.ok, true);
    assert.equal(result.issues.filter((i) => i.severity === "error").length, 0);
  });

  it("bloqueia legenda vazia", () => {
    const result = validateDraft({ ...base, caption: "   " });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "CAPTION_EMPTY"));
  });

  it("exige CTA em objetivo de conversão", () => {
    const result = validateDraft({
      ...base,
      caption: "Post sem link nenhum #AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "MISSING_CTA"));
  });

  it("recusa CTA do objetivo errado (B2C usando link de profissional)", () => {
    const result = validateDraft({
      ...base,
      caption:
        "Conheça os planos em aievolui.com.br/profissional\n#AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "WRONG_CTA"));
  });

  it("recusa preço fora da tabela de planos", () => {
    const result = validateDraft({
      ...base,
      caption:
        "Plano por R$ 39,90\nComece em aievolui.com.br/paciente\n#AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "UNVERIFIED_PRICE"));
  });

  it("aceita preço real da tabela", () => {
    const result = validateDraft({
      ...base,
      objective: "CONVERSION_PRO",
      caption:
        "Premium por R$ 87,90\nConheça os planos em aievolui.com.br/profissional\n#AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.equal(result.ok, true);
  });

  it("bloqueia promessa de cura", () => {
    const result = validateDraft({
      ...base,
      caption:
        "Cura garantida em 3 sessões\nComece em aievolui.com.br/paciente\n#AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "FORBIDDEN_CLAIM"));
  });

  it("exige 2 a 10 slides no carrossel", () => {
    const one = validateDraft({ ...base, format: "CAROUSEL", carouselItems: 1 });
    assert.ok(one.issues.some((i) => i.code === "CAROUSEL_SLIDES"));

    const six = validateDraft({ ...base, format: "CAROUSEL", carouselItems: 6 });
    assert.equal(six.ok, true);
  });

  it("exige roteiro em reel", () => {
    const result = validateDraft({ ...base, format: "REEL", script: "" });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.code === "MISSING_SCRIPT"));
  });

  it("sanitiza HTML da legenda", () => {
    const result = validateDraft({
      ...base,
      caption:
        "<script>alert(1)</script>Comece em aievolui.com.br/paciente\n#AIEvolui #Saude #Consulta #WhatsApp #Mapa",
    });
    assert.ok(!result.sanitizedCaption.includes("<script>"));
  });
});
