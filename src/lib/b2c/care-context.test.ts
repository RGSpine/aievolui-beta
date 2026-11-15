import test from "node:test";
import assert from "node:assert/strict";
import {
  ageInMonths,
  formatAgeLabel,
  formatCareContextBlock,
  parseCareContext,
  suggestLifeStage,
  weeksFromDum,
} from "./care-context";

test("parseCareContext aceita gestação mínima", () => {
  const ctx = parseCareContext({
    lifeStage: "pregnancy",
    dum: "2026-01-15",
    gestationalWeeks: 20,
  });
  assert.equal(ctx?.lifeStage, "pregnancy");
  assert.equal(ctx?.dum, "2026-01-15");
  assert.equal(ctx?.gestationalWeeks, 20);
});

test("parseCareContext rejeita lixo", () => {
  assert.equal(parseCareContext({ lifeStage: "alien" }), null);
});

test("idade em meses e rótulo", () => {
  const dob = new Date("2025-01-15T12:00:00.000Z");
  const now = new Date("2026-03-15T12:00:00.000Z");
  assert.equal(ageInMonths(dob, now), 14);
  assert.equal(formatAgeLabel(dob, now), "14 meses");
});

test("suggestLifeStage: child + DOB → infant/child", () => {
  const infant = suggestLifeStage({
    relationship: "child",
    dateOfBirth: new Date("2025-06-01T12:00:00.000Z"),
    now: new Date("2026-03-01T12:00:00.000Z"),
  });
  assert.equal(infant, "infant");

  const child = suggestLifeStage({
    relationship: "child",
    dateOfBirth: new Date("2020-01-01T12:00:00.000Z"),
    now: new Date("2026-03-01T12:00:00.000Z"),
  });
  assert.equal(child, "child");
});

test("weeksFromDum e bloco de contexto", () => {
  const weeks = weeksFromDum("2026-01-01", new Date("2026-03-12T12:00:00.000Z"));
  assert.ok(weeks != null && weeks >= 9 && weeks <= 11);
  const block = formatCareContextBlock({
    careContext: { lifeStage: "pregnancy", dum: "2026-01-01" },
    relationship: "self",
    now: new Date("2026-03-12T12:00:00.000Z"),
  });
  assert.match(block, /Gestação/);
  assert.match(block, /DUM/);
});
