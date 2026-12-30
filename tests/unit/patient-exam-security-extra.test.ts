// @ts-nocheck
/**
 * Segurança complementar de exames:
 *   - Token HMAC de link compartilhado (document-share) expira e é rejeitado
 *     quando adulterado / expirado.
 *   - Esquema interno `exam-storage://` nunca resolve como URL pública.
 *   - Migrations de Storage/RLS versionadas: bucket privado + deny-all.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac } from "node:crypto";

import {
  verifyPatientExamShareToken,
  isSafeStorageObjectPath,
} from "../../src/lib/document-share-link";
import {
  storagePathFromLegacyPublicUrl,
  storagePathFromInternalScheme,
  resolveExamStoragePath,
} from "../../src/lib/patient-exam-storage";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("token HMAC de compartilhamento de documento", () => {
  it("token expirado é rejeitado", () => {
    // Gera um token com exp no passado usando o mesmo formato do signer.
    process.env.DOCUMENT_SHARE_LINK_SECRET = "segredo-de-teste-com-16+chars";
    const examId = "11111111-1111-4111-8111-111111111111";
    const exp = Math.floor(Date.now() / 1000) - 10;
    const payload = `1|${examId}|${exp}`;
    const sig = createHmac("sha256", process.env.DOCUMENT_SHARE_LINK_SECRET)
      .update(payload)
      .digest("hex");
    const token = Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url");

    assert.equal(verifyPatientExamShareToken(token), null);
  });

  it("token válido é aceito", () => {
    process.env.DOCUMENT_SHARE_LINK_SECRET = "segredo-de-teste-com-16+chars";
    const examId = "11111111-1111-4111-8111-111111111111";
    const exp = Math.floor(Date.now() / 1000) + 300;
    const payload = `1|${examId}|${exp}`;
    const sig = createHmac("sha256", process.env.DOCUMENT_SHARE_LINK_SECRET)
      .update(payload)
      .digest("hex");
    const token = Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url");

    const parsed = verifyPatientExamShareToken(token);
    assert.ok(parsed);
    assert.equal(parsed.examId, examId);
  });

  it("token adulterado é rejeitado", () => {
    process.env.DOCUMENT_SHARE_LINK_SECRET = "segredo-de-teste-com-16+chars";
    const token = "nao-e-um-token-valido";
    assert.equal(verifyPatientExamShareToken(token), null);
  });
});

describe("esquema interno exam-storage:// nunca vira URL pública", () => {
  it("não é prefixo aceito como URL de Storage", () => {
    assert.equal(
      storagePathFromLegacyPublicUrl("exam-storage://u1/p1/laudo.pdf"),
      null,
    );
  });

  it("caminho com traversal não é aceito como objeto seguro", () => {
    assert.equal(isSafeStorageObjectPath("u1/../../p2/laudo.pdf"), false);
  });
});

describe("esquema interno exam-storage:// resolve caminho privado", () => {
  it("extrai o object path de exam-storage://", () => {
    assert.equal(
      storagePathFromInternalScheme("exam-storage://u1/p1/laudo.pdf"),
      "u1/p1/laudo.pdf",
    );
  });

  it("resolveExamStoragePath prioriza storagePath sobre fileUrl legado", () => {
    assert.equal(
      resolveExamStoragePath({
        storagePath: "u1/p1/novo.pdf",
        fileUrl: "https://x.supabase.co/storage/v1/object/public/patient-exams/u1/p1/velho.pdf",
      }),
      "u1/p1/novo.pdf",
    );
  });

  it("resolveExamStoragePath aceita exam-storage:// quando storagePath ausente", () => {
    assert.equal(
      resolveExamStoragePath({ storagePath: null, fileUrl: "exam-storage://u1/p1/laudo.pdf" }),
      "u1/p1/laudo.pdf",
    );
  });
});

describe("migração que remove PatientExam.file_url", () => {
  const migrationSql = readFileSync(
    path.join(
      rootDir,
      "prisma/migrations/20261222002000_patient_exam_drop_file_url/migration.sql",
    ),
    "utf8",
  );
  const schema = readFileSync(path.join(rootDir, "prisma/schema.prisma"), "utf8");

  it("aborta se houver PatientExam sem storage_path antes de dropar file_url", () => {
    assert.match(migrationSql, /RAISE EXCEPTION/);
    assert.match(migrationSql, /storage_path/);
  });

  it("torna storage_path NOT NULL e remove a coluna legada fileUrl", () => {
    assert.match(migrationSql, /ALTER COLUMN "storage_path" SET NOT NULL/);
    // No banco a coluna legada é `"fileUrl"` (camelCase — o schema nunca teve
    // @map("file_url") para PatientExam).
    assert.match(migrationSql, /DROP COLUMN IF EXISTS "fileUrl"/);
  });

  it("usa a coluna real fileUrl no backfill residual (não file_url)", () => {
    const sqlOnly = migrationSql
      .split("\n")
      .filter((line) => !/^\s*--/.test(line))
      .join("\n");
    assert.match(sqlOnly, /substring\("fileUrl" from/);
    assert.equal(/"file_url"/.test(sqlOnly), false);
  });

  it("schema.prisma não tem mais fileUrl em PatientExam", () => {
    const modelBlock = schema.slice(
      schema.indexOf("model PatientExam "),
      schema.indexOf("}", schema.indexOf("model PatientExam ")),
    );
    assert.equal(/\bfileUrl\b/.test(modelBlock), false);
    assert.match(modelBlock, /storagePath\s+String\s+@map\("storage_path"\)/);
  });
});

describe("migrations versionadas de Storage/RLS", () => {
  const sql = readFileSync(
    path.join(rootDir, "docs/supabase/patient-exams-private.sql"),
    "utf8",
  );

  it("declara bucket privado (public = false)", () => {
    assert.match(sql, /INSERT INTO storage\.buckets[\s\S]*'patient-exams'[\s\S]*false/);
  });

  it("inclui deny-all explícito para anon/authenticated em storage.objects", () => {
    assert.match(sql, /CREATE POLICY "deny_all_patient_exams_objects"/);
    assert.match(sql, /TO anon, authenticated/);
    assert.match(sql, /USING \(bucket_id = 'patient-exams' AND false\)/);
  });

  it("remove policy pública antiga do bucket de exames", () => {
    assert.match(sql, /DROP POLICY IF EXISTS "Public read patient-exams"/);
  });
});
