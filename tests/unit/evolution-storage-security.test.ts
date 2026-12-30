/**
 * Segurança do bucket `evolutions` (PDFs de evolução clínica):
 *   - esquema interno `evolution-storage://` nunca é URL pública;
 *   - limpeza de URLs públicas legadas em `Evolution."pdfUrl"`;
 *   - migration aborta se sobrar URL pública antes de virar o bucket privado.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  evolutionStoragePathFromUrl,
  storagePathFromLegacyEvolutionPublicUrl,
} from "../../src/lib/evolution-storage";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const LEGACY_PUBLIC =
  "https://stodvlsapwhwiykfnjxj.supabase.co/storage/v1/object/public/evolutions/fulano_gmail_com/1700000000-Joao.pdf";

describe("evolutionStoragePathFromUrl", () => {
  it("extrai o caminho do esquema interno avantajado evolution-storage://", () => {
    assert.equal(
      evolutionStoragePathFromUrl("evolution-storage://fulano_gmail_com/1700000000-Joao.pdf"),
      "fulano_gmail_com/1700000000-Joao.pdf",
    );
  });

  it("extrai o caminho de uma URL pública legada do bucket evolutions", () => {
    assert.equal(
      evolutionStoragePathFromUrl(LEGACY_PUBLIC),
      "fulano_gmail_com/1700000000-Joao.pdf",
    );
  });

  it("retorna null para valor vazio, nulo ou URL de outro bucket", () => {
    assert.equal(evolutionStoragePathFromUrl(null), null);
    assert.equal(evolutionStoragePathFromUrl(""), null);
    assert.equal(
      evolutionStoragePathFromUrl(
        "https://x.supabase.co/storage/v1/object/public/patient-exams/a/b.pdf",
      ),
      null,
    );
  });

  it("não deixa a query string vazar para o caminho", () => {
    assert.equal(
      evolutionStoragePathFromUrl("evolution-storage://a/b.pdf?token=abc"),
      "a/b.pdf",
    );
  });
});

describe("storagePathFromLegacyEvolutionPublicUrl", () => {
  it("retorna null para o esquema interno (não é URL legada)", () => {
    assert.equal(
      storagePathFromLegacyEvolutionPublicUrl("evolution-storage://a/b.pdf"),
      null,
    );
  });

  it("decodifica o caminho de uma URL pública legada", () => {
    const url =
      "https://x.supabase.co/storage/v1/object/public/evolutions/user/1700-Jo%C3%A3o.pdf";
    assert.equal(
      storagePathFromLegacyEvolutionPublicUrl(url),
      "user/1700-João.pdf",
    );
  });
});

describe("migração de limpeza de URLs legadas do bucket evolutions", () => {
  const migrationSql = readFileSync(
    path.join(
      rootDir,
      "prisma/migrations/20261222003000_evolution_pdf_legacy_url_cleanup/migration.sql",
    ),
    "utf8",
  );
  const sqlOnly = migrationSql
    .split("\n")
    .filter((line) => !/^\s*--/.test(line))
    .join("\n");

  it("usa a coluna real Evolution.\"pdfUrl\" (camelCase)", () => {
    assert.match(sqlOnly, /UPDATE "Evolution"/);
    assert.match(sqlOnly, /"pdfUrl"/);
    assert.equal(/"pdf_url"/.test(sqlOnly), false);
  });

  it("reescreve a URL pública para o esquema interno evolution-storage://", () => {
    assert.match(sqlOnly, /evolution-storage:\/\//);
    assert.match(sqlOnly, /\/storage\/v1\/object\/public\/evolutions\//);
  });

  it("aborta se sobrar URL pública do bucket evolutions", () => {
    assert.match(sqlOnly, /RAISE EXCEPTION/);
    assert.match(sqlOnly, /object\/public\/evolutions/);
  });
});

describe("evolutions-private.sql (bucket privado + deny-all)", () => {
  const sql = readFileSync(
    path.join(rootDir, "docs/supabase/evolutions-private.sql"),
    "utf8",
  );

  it("declara bucket privado (public = false)", () => {
    assert.match(sql, /INSERT INTO storage\.buckets[^;]*'evolutions'[^;]*false/);
  });

  it("cria policy explícita de deny-all para anon/authenticated", () => {
    assert.match(sql, /CREATE POLICY "deny_all_evolutions_objects"/);
    assert.match(sql, /bucket_id = 'evolutions' AND false/);
  });
});
