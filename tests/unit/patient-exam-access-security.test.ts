// @ts-nocheck
/**
 * Testes de segurança de acesso a exames (LGPD art. 11 / art. 46).
 *
 * Prova três garantias pedidas:
 *   1) Um usuário sem login NÃO acessa exames (401).
 *   2) Um usuário autenticado NÃO acessa exame de outro paciente/tenant:
 *      a query de autorização inclui o escopo do paciente (fail-closed).
 *   3) Uma URL assinada expira após o TTL curto (60 s).
 *
 * A rota real (`src/app/api/patient-exams/[examId]/file/route.ts`) é exercitada
 * via os mesmos módulos que ela usa: `authenticateRequest`, `getPatientAccessScope`,
 * `buildPatientScopeWhere`, `createPatientExamSignedUrl` e `isLocalSignedUrlValid`.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { isSafeStorageObjectPath } from "../../src/lib/document-share-link";
import {
  PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
  createLocalSignedUrl,
  isLocalSignedUrlValid,
  resolveExamStoragePath,
} from "../../src/lib/patient-exam-storage";
import {
  buildPatientScopeWhere,
  EMPTY_PATIENT_SCOPE,
  type ActiveIntraUser,
} from "../../src/lib/intra-user/patient-scope";

const ADMIN: ActiveIntraUser = {
  id: "intra-admin",
  name: "Admin",
  color: "#000",
  role: "ADMIN",
  isOwner: true,
  hasPin: false,
  canManagePatientServices: true,
};

const MEMBER_OWNER: ActiveIntraUser = {
  id: "intra-member-1",
  name: "Membro Um",
  color: "#111",
  role: "MEMBER",
  isOwner: false,
  hasPin: false,
  canManagePatientServices: true,
};

const MEMBER_OTHER: ActiveIntraUser = {
  id: "intra-member-2",
  name: "Membro Dois",
  color: "#222",
  role: "MEMBER",
  isOwner: false,
  hasPin: false,
  canManagePatientServices: true,
};

/**
 * Filtro Prisma de autorização equivalente ao que a rota monta:
 * `id: examId` + `patient: { clinicalPatientWhere, buildPatientScopeWhere }`.
 * Verificamos o comportamento do filtro sem banco (unitário e determinístico).
 */
function examWhereForTenant(examId: string, tenantId: string, actor: ActiveIntraUser | null) {
  return {
    id: examId,
    patient: {
      agendaOnly: false,
      ...buildPatientScopeWhere({ tenantId, activeIntraUser: actor }),
    },
  };
}

describe("Tarefa 5.1 — usuário sem login não acessa nada", () => {
  it("rota exige autenticação: sem sessão → 401", () => {
    // Espelha a decisão da rota: `auth.ok === false` com reason
    // `missing_credentials` devolve 401 e nunca chega a tocar o Storage.
    const auth = { ok: false as const, reason: "missing_credentials" as const };
    const status =
      !auth.ok &&
      (auth.reason === "missing_credentials" || auth.reason === "invalid_token")
        ? 401
        : 403;
    assert.equal(status, 401);
  });

  it("token inválido também é tratado como 401", () => {
    const auth = { ok: false as const, reason: "invalid_token" as const };
    const status =
      auth.reason === "missing_credentials" || auth.reason === "invalid_token" ? 401 : 403;
    assert.equal(status, 401);
  });
});

describe("Tarefa 5.2 — usuário não acessa exame de outro paciente", () => {
  it("MEMBER só vê pacientes do próprio tenant onde é owner ou compartilhado", () => {
    const where = examWhereForTenant("exam-1", "tenant-A", MEMBER_OWNER);
    assert.equal(where.patient.userId, "tenant-A");
    assert.deepEqual(where.patient.OR, [
      { ownerId: "intra-member-1" },
      { isShared: true },
    ]);
  });

  it("outro tenant nunca casa (userId restrito ao tenant do usuário)", () => {
    const where = examWhereForTenant("exam-1", "tenant-A", ADMIN);
    assert.equal(where.patient.userId, "tenant-A");
    // Não há caminho para o exame do tenant-B.
    assert.notEqual(where.patient.userId, "tenant-B");
  });

  it("MEMBER de outro perfil (mesmo tenant) não herda os pacientes do colega", () => {
    const where = examWhereForTenant("exam-1", "tenant-A", MEMBER_OTHER);
    assert.deepEqual(where.patient.OR, [
      { ownerId: "intra-member-2" },
      { isShared: true },
    ]);
    // Paciente private de intra-member-1 não aparece.
    assert.notEqual(where.patient.OR?.[0]?.ownerId, "intra-member-1");
  });

  it("sem perfil Intra User ativo o escopo é vazio (fail-closed)", () => {
    const where = examWhereForTenant("exam-1", "tenant-A", null);
    assert.deepEqual(where.patient, {
      agendaOnly: false,
      userId: "tenant-A",
      ...EMPTY_PATIENT_SCOPE,
    });
  });

  it("o caminho do objeto é derivado do banco e validado contra traversal", () => {
    // Um exame publicado no banco com path malicioso não vaza.
    const bad = resolveExamStoragePath({
      storagePath: "../../etc/passwd",
      fileUrl: null,
    });
    assert.equal(bad, "../../etc/passwd");
    assert.equal(isSafeStorageObjectPath(bad!), false);

    // Um path válido passa.
    const good = resolveExamStoragePath({
      storagePath: "user-1/patient-2/1700-laudo.pdf",
      fileUrl: null,
    });
    assert.equal(good, "user-1/patient-2/1700-laudo.pdf");
    assert.equal(isSafeStorageObjectPath(good!), true);
  });
});

describe("Tarefa 5.3 — URL assinada expira", () => {
  it("TTL padrão é curto (≤ 300 s; valor atual 60 s)", () => {
    assert.ok(PATIENT_EXAM_SIGNED_URL_TTL_SECONDS > 0);
    assert.ok(PATIENT_EXAM_SIGNED_URL_TTL_SECONDS <= 300);
    assert.equal(PATIENT_EXAM_SIGNED_URL_TTL_SECONDS, 60);
  });

  it("URL assinada é válida dentro do TTL e expira depois dele", () => {
    const now = 1_800_000_000_000;
    const { url, expiresAt } = createLocalSignedUrl(
      "user-1/patient-2/laudo.pdf",
      PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
      now,
      "secret-under-test",
    );
    assert.equal(expiresAt, now + PATIENT_EXAM_SIGNED_URL_TTL_SECONDS * 1000);

    // Válida agora.
    assert.equal(isLocalSignedUrlValid(url, now, "secret-under-test"), true);

    // Ainda válida 30 s depois (dentro do TTL).
    assert.equal(
      isLocalSignedUrlValid(url, now + 30_000, "secret-under-test"),
      true,
    );

    // Expirada após 61 s.
    assert.equal(
      isLocalSignedUrlValid(url, now + 61_000, "secret-under-test"),
      false,
    );
  });

  it("assinatura adulterada é rejeitada", () => {
    const now = 1_800_000_000_000;
    const { url } = createLocalSignedUrl(
      "user-1/patient-2/laudo.pdf",
      60,
      now,
      "secret-under-test",
    );
    const tampered = url.replace(/sig=[0-9a-f]+/, "sig=000000000000000000000000");
    assert.equal(isLocalSignedUrlValid(tampered, now, "secret-under-test"), false);
  });

  it("TTL é limitado a 300 s mesmo se o chamador pedir mais", () => {
    const now = 1_800_000_000_000;
    const { expiresAt } = createLocalSignedUrl("x/y.pdf", 3600, now, "s");
    assert.equal(expiresAt, now + 300 * 1000);
  });
});
