import { test } from "node:test";
import assert from "node:assert/strict";
import {
  backfillJournalDomains,
  composeJournalBody,
  JOURNAL_DECLARED_MARKER,
  journalBodyForDisplay,
  parseStoredJournalDomains,
  resolveJournalDomains,
} from "./journal-structured";

const payload = {
  domains: {
    hydration: { waterMl: 1500 },
    stool: { bristolType: 2, stoolColor: "black" },
    sleep: { sleepMinutes: 390, sleepQuality: 4 },
    urine: { urineColor: "amber" },
  },
  source: "form" as const,
};

/** Corpo no formato LEGADO (com marcador) — como estão os registros antigos. */
const legacyBody = (waterMl: number) =>
  composeJournalBody({
    text: "relato",
    domains: { domains: { hydration: { waterMl } } },
    withMarker: true,
  }).body;

test("padrão pós-migração: composeJournalBody NÃO grava o marcador", () => {
  const { body } = composeJournalBody({
    text: "relato",
    domains: { domains: { hydration: { waterMl: 1500 } } },
  });
  assert.equal(body, "relato");
  assert.ok(!body.includes(JOURNAL_DECLARED_MARKER));
});

test("com withMarker mantém o formato legado (importadores)", () => {
  const body = legacyBody(500);
  assert.ok(body.includes(JOURNAL_DECLARED_MARKER));
});

test("parseStoredJournalDomains aceita payload válido da coluna", () => {
  const parsed = parseStoredJournalDomains(payload);
  assert.equal(parsed?.domains?.hydration?.waterMl, 1500);
  assert.equal(parsed?.domains?.stool?.bristolType, 2);
});

test("parseStoredJournalDomains rejeita lixo sem derrubar a leitura", () => {
  assert.equal(parseStoredJournalDomains(null), undefined);
  assert.equal(parseStoredJournalDomains(undefined), undefined);
  assert.equal(parseStoredJournalDomains({ domains: "lixo" }), undefined);
  assert.equal(parseStoredJournalDomains({ domains: {} }), undefined);
  assert.equal(parseStoredJournalDomains("string qualquer"), undefined);
});

test("a coluna tem precedência sobre o marcador legado", () => {
  const resolved = resolveJournalDomains({
    body: legacyBody(500),
    domains: { domains: { hydration: { waterMl: 2200 } } },
  });
  assert.equal(resolved?.domains?.hydration?.waterMl, 2200);
});

test("cai para o marcador quando a coluna é null (relato anterior)", () => {
  const resolved = resolveJournalDomains({ body: legacyBody(500), domains: null });
  assert.equal(resolved?.domains?.hydration?.waterMl, 500);
});

test("journalBodyForDisplay não repete o marcador técnico", () => {
  const display = journalBodyForDisplay({
    body: legacyBody(500),
    domains: { domains: { hydration: { waterMl: 2000 } } },
  });
  assert.equal(display.text, "relato");
  assert.ok(!(display.declared ?? "").includes(JOURNAL_DECLARED_MARKER));
  assert.match(display.declared ?? "", /2000 ml/);
});

test("journalBodyForDisplay lê a coluna em relato novo (body sem marcador)", () => {
  const display = journalBodyForDisplay({
    body: "relato",
    domains: { domains: { hydration: { waterMl: 1800 } } },
  });
  assert.equal(display.text, "relato");
  assert.match(display.declared ?? "", /1800 ml/);
});

test("relato antigo sem coluna e sem marcador não inventa medida", () => {
  const display = journalBodyForDisplay({ body: "só texto livre", domains: null });
  assert.equal(display.text, "só texto livre");
  assert.equal(display.declared, null);
  assert.equal(display.domains, undefined);
});

test("backfill preenche só quem tem marcador e coluna nula", async () => {
  const rows = [
    { id: "1", body: legacyBody(900), domains: null as unknown },
    { id: "2", body: "texto livre sem medida", domains: null as unknown },
    {
      id: "3",
      body: legacyBody(900),
      domains: { domains: { hydration: { waterMl: 1 } } } as unknown,
    },
  ];
  const updated: Array<{ id: string; waterMl?: number }> = [];
  const result = await backfillJournalDomains(
    {
      findBatch: async (cursor) => {
        const start = cursor ? rows.findIndex((row) => row.id === cursor) + 1 : 0;
        return rows.slice(start, start + 2);
      },
      updateOne: async (id, domains) => {
        updated.push({ id, waterMl: domains.domains?.hydration?.waterMl });
      },
    },
    { batchSize: 2 },
  );
  assert.equal(result.scanned, 3);
  assert.equal(result.filled, 1);
  assert.equal(result.alreadySet, 1);
  assert.equal(result.unparsable, 1);
  assert.deepEqual(updated, [{ id: "1", waterMl: 900 }]);
});

test("backfill é idempotente na segunda execução", async () => {
  const rows = [{ id: "1", body: legacyBody(900), domains: null as unknown }];
  const deps = {
    findBatch: async () => rows,
    updateOne: async (_id: string, domains: unknown) => {
      rows[0]!.domains = domains;
    },
  };
  const first = await backfillJournalDomains(deps, { batchSize: 10 });
  const second = await backfillJournalDomains(deps, { batchSize: 10 });
  assert.equal(first.filled, 1);
  assert.equal(second.filled, 0);
  assert.equal(second.alreadySet, 1);
});
