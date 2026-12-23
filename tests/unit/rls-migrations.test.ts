/**
 * Guarda de RLS para migrations novas.
 *
 * Regra (docs/RLS-REVIEW.md): toda migration que cria tabela **precisa** de
 * `ENABLE ROW LEVEL SECURITY` no mesmo arquivo — ou de uma policy explícita —
 * cobrindo a tabela criada. O app conecta como owner (Prisma) e não é afetado;
 * sem isso a tabela fica exposta ao PostgREST do Supabase (anon/authenticated).
 *
 * Falhas históricas que este teste passaria a bloquear no PR: ServiceSpace,
 * YieldOfferWindow, patient_google_calendar_account (tokens!), PendingAction,
 * WhatsAppIdentity, CareScheduleItem, HealthProfileMember, ChannelInboundMessage,
 * WhatsAppLinkCode, entre outras (ver migration 20261209000000_rls_catch_all_nov_2026).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const MIGRATIONS_DIR = path.join(process.cwd(), "prisma/migrations");

/** Data-limite: migrations anteriores são legado (cobertas pelo catch-all). */
const REGRA_VALIDA_A_PARTIR_DE = "20261209";

function listMigrationDirs(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{14}_/.test(name))
    .sort();
}

/** Extrai nomes de tabelas criadas por `CREATE TABLE [IF NOT EXISTS] [public.]"X"` ou X. */
export function extractCreatedTables(sql: string): string[] {
  const names = new Set<string>();
  const re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"public"\.)?("?)([A-Za-z0-9_]+)\1\s*\(/gi;
  for (const match of sql.matchAll(re)) {
    names.add(match[2]!);
  }
  return [...names];
}

/** Tabela criada nesta migration cuja RLS não é habilitada em nenhuma migration até ela. */
export type RlsProblem = { migration: string; table: string; reason: string };

export function findRlsProblems(migrations: Array<{ name: string; sql: string }>): RlsProblem[] {
  const problems: RlsProblem[] = [];
  /** tabelas com RLS ligado em migrations conhecidas até o ponto corrente */
  const rlsEnabled = new Set<string>();

  const enableRe =
    /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:"public"\.)?("?)([A-Za-z0-9_]+)\1\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;
  const policyRe =
    /CREATE\s+POLICY\s+\S+\s+ON\s+(?:"public"\.)?("?)([A-Za-z0-9_]+)\1/g;

  for (const migration of migrations) {
    const created = extractCreatedTables(migration.sql);
    // Policies explícitas também exigem RLS; tratamos como evidência de tratamento.
    const withPolicy = new Set<string>();
    for (const m of migration.sql.matchAll(policyRe)) withPolicy.add(m[2]!);
    const enabledHere = new Set<string>();
    for (const m of migration.sql.matchAll(enableRe)) enabledHere.add(m[2]!);

    if (created.length > 0 && migration.name.slice(0, 8) >= REGRA_VALIDA_A_PARTIR_DE) {
      for (const table of created) {
        const handled = enabledHere.has(table) || withPolicy.has(table) || rlsEnabled.has(table);
        if (!handled) {
          problems.push({
            migration: migration.name,
            table,
            reason:
              "CREATE TABLE sem ENABLE ROW LEVEL SECURITY — adicione o ALTER TABLE ... ENABLE ROW LEVEL SECURITY (e a policy deny_postgrest_<tabela>)",
          });
        }
      }
    }

    for (const table of enabledHere) rlsEnabled.add(table);
    for (const table of withPolicy) rlsEnabled.add(table);
  }
  return problems;
}

describe("RLS: toda tabela criada em migration nova habilita RLS", () => {
  const migrations = listMigrationDirs()
    .map((name) => {
      const file = path.join(MIGRATIONS_DIR, name, "migration.sql");
      return existsSync(file) ? { name, sql: readFileSync(file, "utf8") } : null;
    })
    .filter((m): m is { name: string; sql: string } => m !== null);

  it("lê as migrations", () => {
    assert.ok(migrations.length > 50);
  });

  it("nenhuma migration nova cria tabela sem RLS", () => {
    const problems = findRlsProblems(migrations);
    assert.deepEqual(
      problems.map((p) => `${p.migration} → ${p.table}: ${p.reason}`),
      [],
    );
  });

  it("o detector realmente pega o caso proibido (CREATE TABLE sem RLS)", () => {
    const problems = findRlsProblems([
      { name: "20261210000000_sem_rls", sql: 'CREATE TABLE "Foo" ("id" TEXT PRIMARY KEY);' },
    ]);
    assert.equal(problems.length, 1);
    assert.equal(problems[0]!.table, "Foo");
  });

  it("o detector aceita CREATE TABLE com RLS + policy no mesmo arquivo", () => {
    const problems = findRlsProblems([
      {
        name: "20261210000001_com_rls",
        sql: `CREATE TABLE IF NOT EXISTS "bar" ("id" TEXT PRIMARY KEY);
ALTER TABLE "bar" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_postgrest_bar" ON "bar" FOR ALL USING (false) WITH CHECK (false);`,
      },
    ]);
    assert.deepEqual(problems, []);
  });

  it("existirem o catch-all de nov/2026 e o doc de convenção", () => {
    assert.ok(existsSync(path.join(MIGRATIONS_DIR, "20261209000000_rls_catch_all_nov_2026", "migration.sql")));
    assert.ok(existsSync(path.join(process.cwd(), "docs/RLS-REVIEW.md")));
  });
});
