import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeHealthPanorama } from "./health-panorama";

test("panorama vazio + bloco novo fica só o bloco", () => {
  assert.equal(mergeHealthPanorama(null, "Paciente hipertenso."), "Paciente hipertenso.");
});

test("bloco novo vai para o topo e o antigo fica abaixo", () => {
  const out = mergeHealthPanorama("Antigo.", "Novo.");
  assert.equal(out, "Novo.\n\nAntigo.");
});

test("bloco repetido não duplica (inclusive com espaços/caixa diferentes)", () => {
  const out = mergeHealthPanorama("Paciente   hipertenso.", "paciente hipertenso.");
  assert.equal(out, "paciente hipertenso.");
});

test("dedupe preserva o bloco mais recente", () => {
  const out = mergeHealthPanorama("Tosse desde maio.\n\nDor de cabeça.", "Tosse desde maio.");
  assert.equal(out, "Tosse desde maio.\n\nDor de cabeça.");
});

test("nunca corta um bloco ao meio ao respeitar o teto", () => {
  const first = "A".repeat(60);
  const second = "B".repeat(60);
  // Os dois juntos estouram o teto (60 + 2 + 60 > 100). Incoming tem
  // prioridade e fica inteiro; o antigo não entra cortado.
  const out = mergeHealthPanorama(first, second, 100);
  assert.equal(out, second);
});

test("bloco único maior que o teto é truncado (não fica vazio)", () => {
  const out = mergeHealthPanorama(null, "X".repeat(200), 50);
  assert.equal(out.length, 50);
});

test("linhas consecutivas idênticas dentro do bloco são colapsadas", () => {
  const out = mergeHealthPanorama(null, "Linha 1\nLinha 1\nLinha 2");
  assert.equal(out, "Linha 1\nLinha 2");
});
