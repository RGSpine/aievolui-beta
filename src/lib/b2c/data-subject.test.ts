import test from "node:test";
import assert from "node:assert/strict";
import {
  exportHealthProfile,
  deleteHealthProfileCascade,
  type DataSubjectDb,
} from "./data-subject";

function makeFakeDb(overrides: Partial<Record<keyof DataSubjectDb, unknown>> = {}): DataSubjectDb & {
  calls: Record<string, unknown[]>;
} {
  const calls: Record<string, unknown[]> = {};
  const track = (name: string, value: unknown) => {
    (calls[name] ??= []).push(value);
  };
  const base: DataSubjectDb = {
    healthProfile: {
      findUnique: async (args) => {
        track("healthProfile.findUnique", args);
        return {
          id: "hp1",
          name: "Maria",
          relationship: null,
          dateOfBirth: new Date("1980-05-10T00:00:00.000Z"),
          phone: "11999999999",
          insuranceName: "Unimed",
          treatments: "Hipertensão",
          profileNotes: "nota",
          healthPanorama: "panorama",
          careContext: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        };
      },
      delete: async (args) => {
        track("healthProfile.delete", args);
        return { id: "hp1" };
      },
    },
    clinicalSummary: {
      findMany: async (args) => {
        track("clinicalSummary.findMany", args);
        return [
          {
            id: "cs1",
            createdAt: new Date("2026-01-03T00:00:00.000Z"),
            sourceType: "CONSULTATION",
            translatedExplanation: "Explicação",
            originalText: "Texto original",
            structured: null,
          },
        ];
      },
    },
    healthTask: {
      findMany: async (args) => {
        track("healthTask.findMany", args);
        return [
          {
            id: "t1",
            title: "Beber água",
            type: "HABIT",
            isCompleted: false,
            scheduledTime: null,
            createdAt: new Date("2026-01-04T00:00:00.000Z"),
          },
        ];
      },
    },
    healthJournalEntry: {
      findMany: async (args) => {
        track("healthJournalEntry.findMany", args);
        return [
          {
            id: "j1",
            createdAt: new Date("2026-01-05T00:00:00.000Z"),
            source: "CHAT",
            body: "Me senti bem",
            domains: null,
            triage: null,
          },
        ];
      },
    },
    dailyHealthCheck: {
      findMany: async (args) => {
        track("dailyHealthCheck.findMany", args);
        return [
          {
            day: new Date("2026-01-06T00:00:00.000Z"),
            waterMl: 1500,
            sleepMinutes: 420,
            sleepQuality: 4,
            urineColor: "amarelo-claro",
            bristolType: 4,
            stoolColor: "marrom",
            activityMinutes: 30,
          },
        ];
      },
    },
    careScheduleItem: {
      findMany: async (args) => {
        track("careScheduleItem.findMany", args);
        return [
          {
            id: "c1",
            kind: "MEDICATION",
            title: "Losartana",
            dueAt: new Date("2026-01-07T00:00:00.000Z"),
            status: "PENDING",
            completedAt: null,
          },
        ];
      },
    },
    healthProfileMember: {
      findMany: async (args) => {
        track("healthProfileMember.findMany", args);
        return [];
      },
    },
    sharedHealthUpdate: {
      findMany: async (args) => {
        track("sharedHealthUpdate.findMany", args);
        return [];
      },
    },
  };
  const merged = { ...base, ...overrides } as DataSubjectDb;
  Object.assign(merged, { calls });
  return merged as DataSubjectDb & { calls: Record<string, unknown[]> };
}

test("exportHealthProfile retorna null se perfil não existir", async () => {
  const db = makeFakeDb({
    healthProfile: {
      findUnique: async () => null,
      delete: async () => ({ id: "x" }),
    },
  });
  const result = await exportHealthProfile("missing", db);
  assert.equal(result, null);
  // Não deve tocar nas demais tabelas quando o perfil não existe.
  assert.equal(db.calls["clinicalSummary.findMany"], undefined);
});

test("exportHealthProfile exporta o perfil completo sem vazamento de segredos", async () => {
  const db = makeFakeDb();
  const result = await exportHealthProfile("hp1", db);
  assert.ok(result);
  assert.equal(result.format, "aievolui-health-profile-v1");
  assert.equal(result.profile.id, "hp1");
  assert.equal(result.profile.dateOfBirth, "1980-05-10");
  assert.equal(result.consultations.length, 1);
  assert.equal(result.consultations[0]?.id, "cs1");
  assert.equal(result.tasks.length, 1);
  assert.equal(result.journalEntries.length, 1);
  assert.equal(result.dailyChecks.length, 1);
  assert.equal(result.dailyChecks[0]?.day, "2026-01-06");
  assert.equal(result.careSchedule.length, 1);
  assert.equal(result.careTeam.length, 0);
  assert.equal(result.sharedWithProfessionals.length, 0);

  // Nunca deve vazar credenciais em texto livre no JSON exportado.
  const serialized = JSON.stringify(result);
  assert.ok(!/service_role|SUPABASE_/i.test(serialized));
});

test("deleteHealthProfileCascade bloqueia o perfil primário", async () => {
  const db = makeFakeDb({
    healthProfile: {
      findUnique: async () => ({ id: "hp1", isPrimary: true }),
      delete: async () => {
        throw new Error("não deveria deletar o perfil primário");
      },
    },
  });
  const result = await deleteHealthProfileCascade("hp1", db);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /perfil principal/i);
  }
});

test("deleteHealthProfileCascade apaga perfil dependente", async () => {
  const deleted: unknown[] = [];
  const db = makeFakeDb({
    healthProfile: {
      findUnique: async () => ({ id: "hp2", isPrimary: false }),
      delete: async (args: unknown) => {
        deleted.push(args);
        return { id: "hp2" };
      },
    },
  });
  const result = await deleteHealthProfileCascade("hp2", db);
  assert.deepEqual(result, { ok: true, deletedProfileId: "hp2" });
  assert.equal(deleted.length, 1);
});

test("deleteHealthProfileCascade retorna erro quando perfil não existe", async () => {
  const db = makeFakeDb({
    healthProfile: {
      findUnique: async () => null,
      delete: async () => {
        throw new Error("não deveria deletar");
      },
    },
  });
  const result = await deleteHealthProfileCascade("nope", db);
  assert.deepEqual(result, { ok: false, error: "Perfil não encontrado." });
});
