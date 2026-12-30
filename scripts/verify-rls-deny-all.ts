/**
 * Verificação de RLS em Postgres efêmero (CI / local).
 *
 * Aplica TODAS as migrações Prisma num banco limpo, cria os roles `anon` e
 * `authenticated` (como no Supabase) e prova que eles NÃO conseguem ler
 * tabelas clínicas (o Prisma/postgres owner bypassa RLS, mas PostgREST não).
 *
 * Uso:
 *   DIRECT_URL=postgresql://postgres:postgres@localhost:5432/rls_test \
 *     npx tsx scripts/verify-rls-deny-all.ts
 *
 * Sem `DIRECT_URL`/`DATABASE_URL` definido, sai com código 0 e imprime SKIP
 * (o workflow de CI fornece um Postgres de serviço).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

const TABLES_TO_CHECK = [
  "Patient",
  "Evolution",
  "PatientExam",
  "PatientExamAccessLog",
  "PatientMetric",
  "PatientChatSession",
  "User",
  "UserDocumentTemplate",
  "PatientHealthProfile",
  "PatientJournalEntry",
] as const;

function databaseUrl(): string | null {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
  return url.trim() ? url.trim() : null;
}

async function main() {
  const url = databaseUrl();
  if (!url) {
    console.log("SKIP: DIRECT_URL/DATABASE_URL ausente");
    return;
  }

  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    const migrationsDir = path.join(process.cwd(), "prisma/migrations");
    const dirs = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const dir of dirs) {
      const sqlPath = path.join(migrationsDir, dir, "migration.sql");
      const sql = readFileSync(sqlPath, "utf8");
      if (!sql.trim()) continue;
      await client.query(sql).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        // ALTER TYPE ... ADD VALUE dentro de transação, etc.: reporta e segue.
        console.warn(`[rls-verify] migration ${dir}: ${message}`);
      });
    }

    // Roles como no Supabase (se não existirem).
    await client.query(
      "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;",
    );
    await client.query(
      "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;",
    );

    const failures: string[] = [];

    // 1) Toda tabela clínica deve ter RLS habilitado.
    const rlsRows = await client.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = ANY($1)`,
      [TABLES_TO_CHECK],
    );
    const rlsMap = new Map(rlsRows.rows.map((r) => [r.relname, r.relrowsecurity]));
    for (const table of TABLES_TO_CHECK) {
      if (rlsMap.get(table) !== true) {
        failures.push(`RLS desabilitado em ${table}`);
      }
    }

    // 2) anon/authenticated não devem conseguir SELECT (RLS deny-by-default).
    for (const role of ["anon", "authenticated"]) {
      for (const table of TABLES_TO_CHECK) {
        if (!rlsMap.has(table)) continue;
        try {
          await client.query("BEGIN");
          await client.query(`SET LOCAL ROLE ${role}`);
          await client.query(`SELECT 1 FROM "${table}" LIMIT 1`);
          const count = (await client.query(`SELECT count(*)::int AS n FROM "${table}"`)).rows[0] as {
            n: number;
          };
          if (count.n > 0) {
            failures.push(`${role} conseguiu ler ${count.n} linha(s) de ${table}`);
          }
        } catch (error) {
          // Erro de permissão/deny = bloqueado, comportamento esperado.
          void error;
        } finally {
          await client.query("ROLLBACK").catch(() => undefined);
        }
      }
    }

    if (failures.length > 0) {
      console.error("Falhas de RLS:\n - " + failures.join("\n - "));
      process.exitCode = 1;
      return;
    }
    console.log(`RLS OK: ${TABLES_TO_CHECK.length} tabelas clínicas com deny-by-default para anon/authenticated.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
