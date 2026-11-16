import { test } from "node:test";
import assert from "node:assert/strict";
import { planCareScheduleForProfile } from "./sync";
import {
  DEFAULT_CARE_SCHEDULE_PROVIDERS,
  prenatalProvider,
  vaccinesPniProvider,
} from "./providers";
import { formatCareScheduleBlock } from "./service";
import type { CareScheduleItemView } from "./types";

const NOW = new Date("2026-11-15T12:00:00.000Z");

test("cronograma infantil gera vacinas e marcos a partir do nascimento", () => {
  const plan = planCareScheduleForProfile({
    relationship: "child",
    dateOfBirth: new Date("2026-09-01T12:00:00.000Z"),
    careContext: { lifeStage: "infant" },
    now: NOW,
  });
  assert.ok(plan.length > 20, "esperado cronograma extenso para bebê");

  const bcg = plan.find((item) => item.referenceCode === "pni-bcg");
  assert.ok(bcg);
  assert.equal(bcg!.dueAt?.toISOString().slice(0, 10), "2026-09-01");

  const penta1 = plan.find((item) => item.referenceCode === "pni-penta-1");
  assert.ok(penta1);
  // 01/09 + 60 dias = 31/10
  assert.equal(penta1!.dueAt?.toISOString().slice(0, 10), "2026-10-31");
  assert.equal(penta1!.kind, "VACCINE");

  const milestones = plan.filter((item) => item.kind === "MILESTONE");
  assert.ok(milestones.length > 5);

  const sorted = plan.every((item, index) => {
    if (index === 0) return true;
    const prev = plan[index - 1]!.dueAt?.getTime() ?? 0;
    const curr = item.dueAt?.getTime() ?? 0;
    return curr >= prev;
  });
  assert.ok(sorted, "itens devem vir ordenados por vencimento");
});

test("cronograma pré-natal usa DUM como âncora", () => {
  const plan = planCareScheduleForProfile({
    relationship: "self",
    dateOfBirth: new Date("1995-01-01T12:00:00.000Z"),
    careContext: { lifeStage: "pregnancy", dum: "2026-10-01" },
    now: NOW,
    providers: [prenatalProvider],
  });
  assert.ok(plan.length >= 8);
  const first = plan.find(
    (item) => item.referenceCode === "prenatal-1tri-consulta",
  );
  // DUM 01/10 + 0 dias
  assert.equal(first!.dueAt?.toISOString().slice(0, 10), "2026-10-01");
  const usg = plan.find((item) => item.referenceCode === "prenatal-1tri-usg");
  // DUM 01/10 + 77 dias = 17/12/2026
  assert.equal(usg!.dueAt?.toISOString().slice(0, 10), "2026-12-17");
});

test("perfil adulto sem ciclo de vida não recebe calendário infantil", () => {
  const plan = planCareScheduleForProfile({
    relationship: "self",
    dateOfBirth: new Date("1980-05-10T12:00:00.000Z"),
    careContext: { lifeStage: "adult" },
    now: NOW,
  });
  assert.equal(plan.length, 0);
});

test("itens muito distantes no futuro são descartados", () => {
  const plan = planCareScheduleForProfile({
    relationship: "child",
    dateOfBirth: new Date("2024-01-01T12:00:00.000Z"),
    careContext: { lifeStage: "child" },
    now: NOW,
  });
  const limit = new Date(NOW.getTime());
  limit.setUTCDate(limit.getUTCDate() + 365 * 8);
  assert.ok(plan.every((item) => (item.dueAt?.getTime() ?? 0) <= limit.getTime()));
});

test("providers declaram aplicabilidade coerente", () => {
  assert.equal(
    vaccinesPniProvider.appliesTo({ relationship: "self", ageMonths: 30 }),
    true,
  );
  assert.equal(
    vaccinesPniProvider.appliesTo({ relationship: "self", ageMonths: 400 }),
    false,
  );
  assert.equal(DEFAULT_CARE_SCHEDULE_PROVIDERS.length, 3);
});

test("formatCareScheduleBlock resume itens para o prompt", () => {
  const items: CareScheduleItemView[] = [
    {
      id: "1",
      kind: "VACCINE",
      title: "Penta (1ª dose)",
      description: "Aos 2 meses.",
      dueAt: "2026-11-01",
      windowStart: "2026-11-01",
      windowEnd: "2026-12-01",
      status: "PENDING",
      completedAt: null,
      source: "reference_calendar",
      referenceCode: "pni-penta-1",
    },
  ];
  const block = formatCareScheduleBlock(items);
  assert.match(block, /Penta \(1ª dose\)/);
  assert.match(block, /pendente/);
  assert.match(formatCareScheduleBlock([]), /Sem itens/);
});
