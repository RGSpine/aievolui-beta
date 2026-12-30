import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeJournalBody,
  formatDeclaredMeasures,
  JOURNAL_DECLARED_MARKER,
  journalEntryDomains,
  parseDeclaredMeasuresFromBody,
  splitJournalBody,
} from "./journal-structured";

test("compose + parse: ida e volta preserva as medidas (formato legado)", () => {
  const { body } = composeJournalBody({
    text: "Hoje foi um dia difícil.",
    withMarker: true,
    domains: {
      domains: {
        hydration: { waterMl: 1500 },
        stool: { bristolType: 2, stoolColor: "black" },
        sleep: { sleepMinutes: 390, sleepQuality: 4 },
        urine: { urineColor: "amber" },
      },
    },
  });
  assert.match(body, new RegExp(JOURNAL_DECLARED_MARKER));
  const parsed = parseDeclaredMeasuresFromBody(body);
  assert.equal(parsed?.domains?.hydration?.waterMl, 1500);
  assert.equal(parsed?.domains?.stool?.bristolType, 2);
  assert.equal(parsed?.domains?.stool?.stoolColor, "black");
  assert.equal(parsed?.domains?.sleep?.sleepMinutes, 390);
  assert.equal(parsed?.domains?.sleep?.sleepQuality, 4);
  assert.equal(parsed?.domains?.urine?.urineColor, "amber");
});

test("sem domínios o corpo é o texto puro (retrocompatível)", () => {
  const { body, source } = composeJournalBody({ text: "só texto" });
  assert.equal(body, "só texto");
  assert.equal(source, "text");
  assert.equal(parseDeclaredMeasuresFromBody(body), undefined);
});

test("texto + transcrição entram juntos e a origem é 'mixed'", () => {
  const { body, source } = composeJournalBody({
    text: "nota escrita",
    transcript: "fala transcrita do paciente",
  });
  assert.equal(source, "mixed");
  assert.match(body, /nota escrita/);
  assert.match(body, /fala transcrita do paciente/);
});

test("transcrição igual ao texto não duplica", () => {
  const { body } = composeJournalBody({ text: "mesma coisa", transcript: "mesma coisa" });
  assert.equal(body, "mesma coisa");
});

test("só áudio tem origem 'audio'", () => {
  const { source } = composeJournalBody({ transcript: "áudio transcrito aqui" });
  assert.equal(source, "audio");
});

test("splitJournalBody separa o que o paciente lê do bloco técnico", () => {
  const { body } = composeJournalBody({
    text: "relato",
    withMarker: true,
    domains: { domains: { hydration: { waterMl: 2000 } } },
  });
  const split = splitJournalBody(body);
  assert.equal(split.text, "relato");
  assert.match(split.declared ?? "", /2000 ml/);
  assert.equal(split.domains?.domains?.hydration?.waterMl, 2000);
});

test("formatDeclaredMeasures traduz ids em linguagem legível", () => {
  const text = formatDeclaredMeasures({
    domains: {
      hydration: { waterMl: 500 },
      stool: { bristolType: 4 },
      urine: { urineColor: "dark" },
    },
  });
  assert.match(text, /500 ml/);
  assert.match(text, /Bristol 4/);
  assert.match(text, /amarela escura/i);
});

test("journalEntryDomains usa o declarado e ignora heurística conflitante", () => {
  const { body } = composeJournalBody({
    text: "bebi uns 3 copos de água",
    withMarker: true,
    domains: { domains: { hydration: { waterMl: 1200 } } },
  });
  const { summary } = journalEntryDomains(body);
  const water = summary.domains.find((d) => d.domain === "hydration")!;
  assert.equal(water.measures.waterMl?.value, 1200);
  assert.equal(water.measures.waterMl?.confidence, "reported");
});
