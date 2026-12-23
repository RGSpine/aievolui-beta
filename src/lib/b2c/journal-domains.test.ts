import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractJournalDomains,
  formatJournalDomainTierBlock,
  JOURNAL_DOMAINS,
} from "./journal-domains";

test("hidratação: ml explícito é 'reported' e não vira estimativa", () => {
  const s = extractJournalDomains("Hoje bebi 1500 ml de água ao longo do dia.");
  const water = s.domains.find((d) => d.domain === "hydration")!;
  assert.equal(water.mentions, true);
  assert.equal(water.measures.waterMl?.value, 1500);
  assert.equal(water.measures.waterMl?.confidence, "reported");
});

test("hidratação: 'litros' e 'copos' convertem, com copos marcados como estimado", () => {
  const liters = extractJournalDomains("bebi 2 litros de água");
  assert.equal(
    liters.domains.find((d) => d.domain === "hydration")!.measures.waterMl?.value,
    2000,
  );

  const cups = extractJournalDomains("tomei 3 copos de água hoje");
  const hydration = cups.domains.find((d) => d.domain === "hydration")!;
  assert.equal(hydration.measures.cups?.value, 3);
  assert.equal(hydration.measures.waterMl?.value, 750);
  assert.equal(hydration.measures.waterMl?.confidence, "estimated");
});

test("'bebi água' sem medida: menciona mas não inventa ml", () => {
  const s = extractJournalDomains("Bebi água hoje, esqueci de contar.");
  const water = s.domains.find((d) => d.domain === "hydration")!;
  assert.equal(water.mentions, true);
  assert.equal(water.measures.waterMl, undefined);
});

test("alimentação: refeições citadas sem deduzir calorias ou nutrientes", () => {
  const s = extractJournalDomains("Almocei arroz, feijão e frango. Pulei o jantar.");
  const nutrition = s.domains.find((d) => d.domain === "nutrition")!;
  assert.equal(nutrition.mentions, true);
  assert.ok(nutrition.measures.meals?.includes("almoco") || nutrition.measures.meals?.includes("almoço"));
  assert.ok(nutrition.measures.meals?.includes("jantar"));
  // nada de kcal inventado
  assert.equal(Object.keys(nutrition.measures).includes("calories"), false);
});

test("urina: cor inferida do adjetivo, mas só quando há menção de urina", () => {
  const dark = extractJournalDomains("A urina hoje estava bem escura.");
  assert.equal(dark.domains.find((d) => d.domain === "urine")!.measures.urineColor, "dark");

  const amber = extractJournalDomains("urina cor de âmbar depois do treino");
  assert.equal(
    amber.domains.find((d) => d.domain === "urine")!.measures.urineColor,
    "amber",
  );

  const yellowish = extractJournalDomains("Minha urina está amarela escura.");
  assert.equal(
    yellowish.domains.find((d) => d.domain === "urine")!.measures.urineColor,
    "dark",
  );

  // "camisa escura" não é urina
  const notUrine = extractJournalDomains("Usei uma camisa escura hoje.");
  assert.equal(notUrine.domains.find((d) => d.domain === "urine")!.mentions, false);
});

test("fezes: Bristol por número explícito e por linguagem leiga", () => {
  const explicit = extractJournalDomains("Fezes Bristol 4, lisa.");
  assert.equal(
    explicit.domains.find((d) => d.domain === "stool")!.measures.bristolType,
    4,
  );

  const word = extractJournalDomains("As fezes saíram em pedrinhas duras.");
  const stool = word.domains.find((d) => d.domain === "stool")!;
  assert.equal(stool.measures.bristolType, 1);

  const black = extractJournalDomains("Fezes pretas hoje, me preocupei.");
  assert.equal(
    black.domains.find((d) => d.domain === "stool")!.measures.stoolColor,
    "black",
  );
});

test("sono: horas viram minutos e qualidade vem do adjetivo", () => {
  const s = extractJournalDomains("Dormi 7 horas, foi uma noite boa.");
  const sleep = s.domains.find((d) => d.domain === "sleep")!;
  assert.equal(sleep.measures.sleepMinutes, 420);
  assert.equal(sleep.measures.sleepQuality, 4);

  const awakenings = extractJournalDomains("Dormi mal, acordei 4 vezes.");
  assert.equal(
    awakenings.domains.find((d) => d.domain === "sleep")!.measures.moodNote,
    "acordou 4x",
  );
});

test("domínios silenciosos são reportados como silêncio, não como zero", () => {
  const s = extractJournalDomains("Dormi bem.");
  assert.deepEqual(s.mentioned, ["sleep"]);
  assert.ok(s.silent.includes("hydration"));
  assert.ok(s.silent.includes("stool"));
  assert.equal(s.silent.length + s.mentioned.length, JOURNAL_DOMAINS.length);
});

test("medida declarada no formulário vence a heurística do texto", () => {
  const s = extractJournalDomains("bebi bastante água", {
    domains: { hydration: { waterMl: 2400 } },
  });
  const water = s.domains.find((d) => d.domain === "hydration")!;
  assert.equal(water.mentions, true);
  assert.equal(water.measures.waterMl?.value, 2400);
  assert.equal(water.measures.waterMl?.confidence, "reported");
});

test("estruturado inválido é ignorado sem quebrar", () => {
  const s = extractJournalDomains("dormi 8 horas", {
    domains: { hydration: { waterMl: 99999 }, stool: { bristolType: 99 } },
  });
  assert.equal(
    s.domains.find((d) => d.domain === "hydration")!.measures.waterMl,
    undefined,
  );
  assert.equal(s.domains.find((d) => d.domain === "stool")!.measures.bristolType, undefined);
});

test("bloco T5 separa tendência, detalhe e texto literal", () => {
  const block = formatJournalDomainTierBlock({
    entries: [
      {
        dateLabel: "17/11",
        sourceLabel: "Áudio",
        body: "Bebi 1200 ml. Fezes Bristol 6, pastosas.",
      },
      { dateLabel: "16/11", sourceLabel: "Texto", body: "Dormi 5 horas, noite ruim." },
    ],
  });
  assert.match(block, /Janela do relato: 2 entrada/);
  assert.match(block, /Fezes \(Bristol \/ cor\)/);
  assert.match(block, /Ingestão hídrica/);
  assert.match(block, /Sem relato na janela/);
  assert.match(block, /Texto literal/);
  assert.match(block, /não é ausência de sintoma/i);
});

test("sem relatos o bloco é explícito e não vazio", () => {
  const block = formatJournalDomainTierBlock({ entries: [] });
  assert.match(block, /Sem relato próprio do paciente/);
});
