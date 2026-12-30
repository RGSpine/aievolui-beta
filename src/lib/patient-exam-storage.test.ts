import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPatientExamDownloadName,
  resolveExamStoragePath,
  storagePathFromLegacyPublicUrl,
} from "./patient-exam-storage";
import { isSafeStorageObjectPath } from "./document-share-link";

describe("storagePathFromLegacyPublicUrl", () => {
  it("extrai o caminho de uma URL pública do bucket de exames", () => {
    assert.equal(
      storagePathFromLegacyPublicUrl(
        "https://proj.supabase.co/storage/v1/object/public/patient-exams/u1/p1/1700000000-laudo.pdf",
      ),
      "u1/p1/1700000000-laudo.pdf",
    );
  });

  it("decodifica caracteres escapados e descarta a query string", () => {
    assert.equal(
      storagePathFromLegacyPublicUrl(
        "https://proj.supabase.co/storage/v1/object/public/patient-exams/u1/p1/laudo%20final.pdf?x=1",
      ),
      "u1/p1/laudo final.pdf",
    );
  });

  it("devolve null fora do bucket de exames", () => {
    assert.equal(
      storagePathFromLegacyPublicUrl(
        "https://proj.supabase.co/storage/v1/object/public/images/logo.png",
      ),
      null,
    );
    assert.equal(storagePathFromLegacyPublicUrl(null), null);
    assert.equal(storagePathFromLegacyPublicUrl(""), null);
  });
});

describe("resolveExamStoragePath", () => {
  it("prefere storagePath quando preenchido", () => {
    assert.equal(
      resolveExamStoragePath({
        storagePath: "u1/p1/novo.pdf",
        fileUrl: "https://proj.supabase.co/storage/v1/object/public/patient-exams/u1/p1/velho.pdf",
      }),
      "u1/p1/novo.pdf",
    );
  });

  it("cai para a URL legada quando o backfill ainda não rodou", () => {
    assert.equal(
      resolveExamStoragePath({
        storagePath: null,
        fileUrl: "https://proj.supabase.co/storage/v1/object/public/patient-exams/u1/p1/x.pdf",
      }),
      "u1/p1/x.pdf",
    );
  });

  it("devolve null quando não há como resolver", () => {
    assert.equal(resolveExamStoragePath({ storagePath: null, fileUrl: null }), null);
  });
});

describe("isSafeStorageObjectPath", () => {
  it("aceita caminho relativo normal", () => {
    assert.equal(isSafeStorageObjectPath("user/patient/123-exame.pdf"), true);
  });

  it("rejeita path traversal, esquemas e barra inicial", () => {
    assert.equal(isSafeStorageObjectPath("../secret.pdf"), false);
    assert.equal(isSafeStorageObjectPath("a/../../b.pdf"), false);
    assert.equal(isSafeStorageObjectPath("/etc/passwd"), false);
    assert.equal(isSafeStorageObjectPath("https://evil.com/x.pdf"), false);
    assert.equal(isSafeStorageObjectPath("file:///etc/passwd"), false);
    assert.equal(isSafeStorageObjectPath("a\\b.pdf"), false);
    assert.equal(isSafeStorageObjectPath(""), false);
  });
});

describe("buildPatientExamDownloadName", () => {
  it("usa o título e preserva a extensão", () => {
    assert.equal(
      buildPatientExamDownloadName({
        title: "Laudo cardiológico.pdf",
        fileType: "application/pdf",
      }),
      "Laudo_cardiologico.pdf",
    );
  });

  it("acrescenta extensão pelo MIME quando falta", () => {
    assert.equal(
      buildPatientExamDownloadName({ title: "Raio X", fileType: "image/png" }),
      "Raio_X.png",
    );
  });

  it("usa o nome do objeto quando não há título", () => {
    assert.equal(
      buildPatientExamDownloadName({
        title: null,
        fileType: "application/pdf",
        storagePath: "u1/p1/1700-exame.pdf",
      }),
      "1700-exame.pdf",
    );
  });

  it("nunca devolve nome vazio nem com aspas", () => {
    const name = buildPatientExamDownloadName({ title: '""..\\', fileType: null });
    assert.ok(name.length > 0);
    assert.ok(!name.includes('"'));
    assert.ok(!name.includes("\\"));
  });
});
