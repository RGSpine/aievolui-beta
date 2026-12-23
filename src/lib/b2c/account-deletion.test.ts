import test from "node:test";
import assert from "node:assert/strict";
import { deleteB2cPatientAccount } from "./account-deletion";

type TxCalls = {
  deletes: Array<{ model: string; where: unknown }>;
  patientUpdate: { where: unknown; data: Record<string, unknown> } | null;
};

function makeFakeDb(opts: {
  patient?: { id: string; name: string | null } | null;
  profileIds?: string[];
  failTx?: boolean;
}): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  txCalls: TxCalls;
} {
  const txCalls: TxCalls = { deletes: [], patientUpdate: null };
  const deleteModel = (model: string) => async (args: { where: unknown }) => {
    txCalls.deletes.push({ model, where: args.where });
    return { count: 1 };
  };
  const tx = {
    healthProfile: { deleteMany: deleteModel("healthProfile") },
    healthProfileMember: { deleteMany: deleteModel("healthProfileMember") },
    patientConsent: { deleteMany: deleteModel("patientConsent") },
    showcaseInquiry: { deleteMany: deleteModel("showcaseInquiry") },
    showcaseMessage: { deleteMany: deleteModel("showcaseMessage") },
    patientGoogleCalendarAccount: {
      deleteMany: deleteModel("patientGoogleCalendarAccount"),
    },
    patient: {
      update: async (args: { where: unknown; data: Record<string, unknown> }) => {
        txCalls.patientUpdate = args;
        return { id: "p1", ...args.data };
      },
    },
  };

  const db = {
    patient: {
      findUnique: async () => opts.patient ?? null,
    },
    healthProfile: {
      findMany: async () =>
        (opts.profileIds ?? []).map((id) => ({ id })),
    },
    $transaction: async (fn: (txArg: typeof tx) => Promise<unknown>) => {
      if (opts.failTx) throw new Error("db down");
      return fn(tx);
    },
  };
  return { db, txCalls };
}

test("retorna 401 quando authUserId vazio", async () => {
  const { db } = makeFakeDb({});
  const res = await deleteB2cPatientAccount("", { prismaClient: db });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 401);
});

test("retorna 404 quando paciente não existe", async () => {
  const { db } = makeFakeDb({ patient: null });
  const res = await deleteB2cPatientAccount("auth-1", { prismaClient: db });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 404);
});

test("exclui dados B2C, anonimiza Patient e registra auditoria", async () => {
  const { db, txCalls } = makeFakeDb({
    patient: { id: "p1", name: "Maria" },
    profileIds: ["hp1", "hp2"],
  });
  let auditInput: unknown = null;
  let deletedAuthId: string | null = null;

  const res = await deleteB2cPatientAccount("auth-1", {
    prismaClient: db,
    deleteAuthUser: async (id) => {
      deletedAuthId = id;
      return { error: null };
    },
    audit: async (input) => {
      auditInput = input;
    },
  });

  assert.deepEqual(res, {
    ok: true,
    anonymizedPatientId: "p1",
    deletedProfiles: 2,
  });

  // Perfis do titular foram apagados por id.
  const hpDelete = txCalls.deletes.find((d) => d.model === "healthProfile");
  assert.deepEqual(hpDelete?.where, { id: { in: ["hp1", "hp2"] } });

  // Consentimentos e dados B2C presos ao Patient foram removidos.
  const touched = txCalls.deletes.map((d) => d.model);
  assert.ok(touched.includes("healthProfileMember"));
  assert.ok(touched.includes("patientConsent"));
  assert.ok(touched.includes("showcaseInquiry"));
  assert.ok(touched.includes("showcaseMessage"));
  assert.ok(touched.includes("patientGoogleCalendarAccount"));

  // Patient foi anonimizado (não deletado).
  assert.ok(txCalls.patientUpdate);
  const data = txCalls.patientUpdate!.data;
  assert.equal(data.name, "Paciente excluído");
  assert.equal(data.email, null);
  assert.equal(data.phone, null);
  assert.equal(data.cpf, null);
  assert.equal(data.payerCpf, null);
  assert.equal(data.dateOfBirth, null);
  assert.equal(data.authUserId, null);

  // Supabase Auth removido.
  assert.equal(deletedAuthId, "auth-1");

  // Auditoria registrada sem conteúdo clínico.
  const audit = auditInput as { action: string; patientId: string; metadata: Record<string, unknown> };
  assert.equal(audit.action, "ACCOUNT_DELETE");
  assert.equal(audit.patientId, "p1");
  assert.equal(audit.metadata.deletedProfiles, 2);
  assert.equal(audit.metadata.authDeleted, true);
});

test("falha na transação retorna 500 sem tocar no Auth", async () => {
  const { db } = makeFakeDb({
    patient: { id: "p1", name: "Maria" },
    profileIds: ["hp1"],
    failTx: true,
  });
  let authTouched = false;
  const res = await deleteB2cPatientAccount("auth-1", {
    prismaClient: db,
    deleteAuthUser: async () => {
      authTouched = true;
      return { error: null };
    },
    audit: async () => {},
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 500);
  assert.equal(authTouched, false);
});

test("falha no Auth não desfaz a exclusão; auditoria registra authDeleted=false", async () => {
  const { db } = makeFakeDb({
    patient: { id: "p1", name: "Maria" },
    profileIds: [],
  });
  type AuditRecord = { metadata?: Record<string, unknown> };
  const auditBox: { value: AuditRecord | null } = { value: null };
  const res = await deleteB2cPatientAccount("auth-1", {
    prismaClient: db,
    deleteAuthUser: async () => ({ error: { message: "auth unavailable" } }),
    audit: async (input) => {
      auditBox.value = input;
    },
  });
  assert.equal(res.ok, true);
  assert.equal(auditBox.value?.metadata?.authDeleted, false);
});
