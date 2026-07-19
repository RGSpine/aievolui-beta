import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_PATIENT_SCOPE,
  buildPatientScopeWhere,
  canIntraUserAccessPatient,
  scopedPatientWhereOrEmpty,
} from "@/lib/intra-user/patient-scope";
import {
  maxIntraUsersForPlan,
  planSupportsIntraUsers,
} from "@/lib/intra-user/constants";
import { normalizePlanTier } from "@/lib/plan-tier";

const tenantId = "tenant_1";
const member = {
  id: "iu_member",
  name: "Ana",
  color: "#000",
  role: "MEMBER" as const,
  isOwner: false,
  hasPin: false,
};
const memberB = {
  id: "iu_member_b",
  name: "Bruno",
  color: "#111",
  role: "MEMBER" as const,
  isOwner: false,
  hasPin: false,
};
const admin = {
  id: "iu_admin",
  name: "Admin",
  color: "#000",
  role: "ADMIN" as const,
  isOwner: true,
  hasPin: true,
};

describe("buildPatientScopeWhere", () => {
  it("deny (default) com perfil null → escopo vazio (fail-closed)", () => {
    const where = buildPatientScopeWhere({ tenantId, activeIntraUser: null });
    assert.equal(where.userId, tenantId);
    assert.deepEqual(where.id, EMPTY_PATIENT_SCOPE.id);
  });

  it("whenNoProfile=tenant com perfil null → só filtra tenant", () => {
    const where = buildPatientScopeWhere({
      tenantId,
      activeIntraUser: null,
      whenNoProfile: "tenant",
    });
    assert.deepEqual(where, { userId: tenantId });
  });

  it("ADMIN vê o tenant inteiro", () => {
    const where = buildPatientScopeWhere({ tenantId, activeIntraUser: admin });
    assert.deepEqual(where, { userId: tenantId });
  });

  it("MEMBER vê próprios ou shared", () => {
    const where = buildPatientScopeWhere({ tenantId, activeIntraUser: member });
    assert.equal(where.userId, tenantId);
    assert.deepEqual(where.OR, [
      { ownerId: member.id },
      { isShared: true },
    ]);
  });
});

describe("canIntraUserAccessPatient (RBAC em memória)", () => {
  it("sem perfil → negado (fail-closed / perfil ausente)", () => {
    assert.equal(
      canIntraUserAccessPatient({ ownerId: member.id, isShared: false }, null),
      false,
    );
    assert.equal(
      canIntraUserAccessPatient({ ownerId: null, isShared: true }, null),
      false,
    );
  });

  it("ADMIN acessa qualquer paciente do tenant (próprio, alheio, shared, orphan)", () => {
    assert.equal(
      canIntraUserAccessPatient({ ownerId: member.id, isShared: false }, admin),
      true,
    );
    assert.equal(
      canIntraUserAccessPatient({ ownerId: null, isShared: false }, admin),
      true,
    );
    assert.equal(
      canIntraUserAccessPatient({ ownerId: memberB.id, isShared: true }, admin),
      true,
    );
  });

  it("MEMBER acessa próprio paciente", () => {
    assert.equal(
      canIntraUserAccessPatient({ ownerId: member.id, isShared: false }, member),
      true,
    );
  });

  it("MEMBER acessa paciente shared de outro", () => {
    assert.equal(
      canIntraUserAccessPatient(
        { ownerId: memberB.id, isShared: true },
        member,
      ),
      true,
    );
  });

  it("MEMBER NÃO acessa paciente privado de outro (IDOR)", () => {
    assert.equal(
      canIntraUserAccessPatient(
        { ownerId: memberB.id, isShared: false },
        member,
      ),
      false,
    );
  });

  it("MEMBER NÃO acessa paciente orphan (ownerId null, não shared)", () => {
    assert.equal(
      canIntraUserAccessPatient({ ownerId: null, isShared: false }, member),
      false,
    );
  });
});

describe("scopedPatientWhereOrEmpty (Bearer / scope null / denied)", () => {
  it("scope null (ex.: Bearer sem Intra User resolvido) → escopo vazio", () => {
    const where = scopedPatientWhereOrEmpty(tenantId, null);
    assert.equal(where.userId, tenantId);
    assert.deepEqual(where.id, EMPTY_PATIENT_SCOPE.id);
  });

  it("scope.denied=true (perfil pendente) → escopo vazio", () => {
    const where = scopedPatientWhereOrEmpty(tenantId, {
      activeIntraUser: null,
      denied: true,
    });
    assert.equal(where.userId, tenantId);
    assert.deepEqual(where.id, EMPTY_PATIENT_SCOPE.id);
  });

  it("ADMIN com denied=false → tenant inteiro", () => {
    const where = scopedPatientWhereOrEmpty(tenantId, {
      activeIntraUser: admin,
      denied: false,
    });
    assert.deepEqual(where, { userId: tenantId });
  });

  it("MEMBER com denied=false → próprios ou shared", () => {
    const where = scopedPatientWhereOrEmpty(tenantId, {
      activeIntraUser: member,
      denied: false,
    });
    assert.deepEqual(where.OR, [
      { ownerId: member.id },
      { isShared: true },
    ]);
  });

  it("denied=true mesmo com activeIntraUser presente → ainda fail-closed", () => {
    // Caller marca denied explicitamente; não promover a ADMIN/MEMBER.
    const where = scopedPatientWhereOrEmpty(tenantId, {
      activeIntraUser: admin,
      denied: true,
    });
    assert.deepEqual(where.id, EMPTY_PATIENT_SCOPE.id);
  });
});

describe("limites de plano Intra User", () => {
  it("Consultório = 3, Clínica = 6, individuais = 1", () => {
    assert.equal(maxIntraUsersForPlan(normalizePlanTier("CONSULTORIO")), 3);
    assert.equal(maxIntraUsersForPlan(normalizePlanTier("CLINICA")), 6);
    assert.equal(maxIntraUsersForPlan(normalizePlanTier("BASICO")), 1);
    assert.equal(maxIntraUsersForPlan(normalizePlanTier("PROFISSIONAL")), 1);
    assert.equal(maxIntraUsersForPlan(normalizePlanTier("PREMIUM")), 1);
  });

  it("apenas Consultório/Clínica suportam múltiplos perfis", () => {
    assert.equal(planSupportsIntraUsers(normalizePlanTier("CONSULTORIO")), true);
    assert.equal(planSupportsIntraUsers(normalizePlanTier("CLINICA")), true);
    assert.equal(planSupportsIntraUsers(normalizePlanTier("BASICO")), false);
    assert.equal(planSupportsIntraUsers(normalizePlanTier("PREMIUM")), false);
  });
});
