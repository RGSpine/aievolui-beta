/**
 * Direitos do titular (LGPD art. 18): portabilidade (exportar) e eliminação
 * (excluir o perfil de saúde) do Mapa de Saúde B2C.
 *
 * Escopo: os dados clínicos de UM `HealthProfile` (inclui dependentes). A
 * identidade/conta (auth) fica fora — excluir a conta é outro fluxo.
 *
 * Regras:
 * - **Exportar** devolve JSON estruturado, legível, sem tokens/segredos.
 * - **Excluir** remove o perfil e tudo que pende dele via cascade no schema
 *   (resumos, tarefas, relatos, check-ins, cronograma, compartilhamentos,
 *   vínculos, convites aceitos, sessão de chat, dual bookings). O perfil
 *   primário (titular) não é excluído por aqui: para ele resta a exclusão da
 *   conta — guarda do prontuário (art. 16, I).
 */
import { prisma } from "@/lib/prisma";
import { parseStoredConsultationStructured } from "@/lib/b2c/consultation-structured";
import { parseCareContext } from "@/lib/b2c/care-context";
import { journalBodyForDisplay } from "@/lib/b2c/journal-structured";
import { parseJournalTriage } from "@/lib/clinical-chat/assess-journal-entry";

/**
 * Subconjunto do Prisma usado pelas funções deste módulo. Permite injetar um
 * fake cliente em testes sem banco de dados (default: `prisma` real).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRow = any;

export type DataSubjectDb = {
  healthProfile: {
    findUnique: (args: unknown) => Promise<AnyRow>;
    delete: (args: unknown) => Promise<AnyRow>;
  };
  clinicalSummary: { findMany: (args: unknown) => Promise<AnyRow[]> };
  healthTask: { findMany: (args: unknown) => Promise<AnyRow[]> };
  healthJournalEntry: { findMany: (args: unknown) => Promise<AnyRow[]> };
  dailyHealthCheck: { findMany: (args: unknown) => Promise<AnyRow[]> };
  careScheduleItem: { findMany: (args: unknown) => Promise<AnyRow[]> };
  healthProfileMember: { findMany: (args: unknown) => Promise<AnyRow[]> };
  sharedHealthUpdate: { findMany: (args: unknown) => Promise<AnyRow[]> };
};

export type HealthProfileExport = {
  exportedAt: string;
  format: "aievolui-health-profile-v1";
  profile: {
    id: string;
    name: string;
    relationship: string | null;
    dateOfBirth: string | null;
    phone: string | null;
    insuranceName: string | null;
    treatments: string | null;
    profileNotes: string | null;
    healthPanorama: string | null;
    careContext: unknown;
    createdAt: string;
    updatedAt: string;
  };
  consultations: Array<{
    id: string;
    createdAt: string;
    sourceType: string | null;
    explanation: string;
    professionalName: string | null;
    specialty: string | null;
    recommendations: string[];
    attentionPoints: string[];
    orientations: string[];
    originalText: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    type: string;
    isCompleted: boolean;
    scheduledTime: string | null;
    createdAt: string;
  }>;
  journalEntries: Array<{
    id: string;
    createdAt: string;
    source: string;
    text: string;
    declared: string | null;
    domains: unknown;
    triage: unknown;
  }>;
  dailyChecks: Array<{
    day: string;
    waterMl: number | null;
    sleepMinutes: number | null;
    sleepQuality: number | null;
    urineColor: string | null;
    bristolType: number | null;
    stoolColor: string | null;
    activityMinutes: number | null;
  }>;
  careSchedule: Array<{
    id: string;
    kind: string;
    title: string;
    dueAt: string | null;
    status: string;
    completedAt: string | null;
  }>;
  careTeam: Array<{
    role: string;
    status: string;
    scopes: unknown;
    invitedEmail: string | null;
    invitedName: string | null;
  }>;
  sharedWithProfessionals: Array<{
    professionalName: string | null;
    status: string;
    createdAt: string;
  }>;
};

export async function exportHealthProfile(
  healthProfileId: string,
  db: DataSubjectDb = prisma as unknown as DataSubjectDb,
): Promise<HealthProfileExport | null> {
  const profile = await db.healthProfile.findUnique({
    where: { id: healthProfileId },
    select: {
      id: true,
      name: true,
      relationship: true,
      dateOfBirth: true,
      phone: true,
      insuranceName: true,
      treatments: true,
      profileNotes: true,
      healthPanorama: true,
      careContext: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!profile) return null;

  const [
    summaries,
    tasks,
    journal,
    dailyChecks,
    careItems,
    members,
    sharedUpdates,
  ] = await Promise.all([
    db.clinicalSummary.findMany({
      where: { healthProfileId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        sourceType: true,
        translatedExplanation: true,
        originalText: true,
        structured: true,
      },
    }),
    db.healthTask.findMany({
      where: { healthProfileId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        type: true,
        isCompleted: true,
        scheduledTime: true,
        createdAt: true,
      },
    }),
    db.healthJournalEntry.findMany({
      where: { healthProfileId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        source: true,
        body: true,
        domains: true,
        triage: true,
      },
    }),
    db.dailyHealthCheck.findMany({
      where: { healthProfileId },
      orderBy: { day: "desc" },
      select: {
        day: true,
        waterMl: true,
        sleepMinutes: true,
        sleepQuality: true,
        urineColor: true,
        bristolType: true,
        stoolColor: true,
        activityMinutes: true,
      },
    }),
    db.careScheduleItem.findMany({
      where: { healthProfileId },
      orderBy: { dueAt: "asc" },
      select: {
        id: true,
        kind: true,
        title: true,
        dueAt: true,
        status: true,
        completedAt: true,
      },
    }),
    db.healthProfileMember.findMany({
      where: { healthProfileId, status: { not: "REVOKED" } },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        status: true,
        scopes: true,
        invitedEmail: true,
        invitedName: true,
      },
    }),
    db.sharedHealthUpdate.findMany({
      where: { healthProfileId },
      orderBy: { createdAt: "desc" },
      select: {
        status: true,
        createdAt: true,
        professional: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    format: "aievolui-health-profile-v1",
    profile: {
      id: profile.id,
      name: profile.name,
      relationship: profile.relationship,
      dateOfBirth: profile.dateOfBirth
        ? profile.dateOfBirth.toISOString().slice(0, 10)
        : null,
      phone: profile.phone,
      insuranceName: profile.insuranceName,
      treatments: profile.treatments,
      profileNotes: profile.profileNotes,
      healthPanorama: profile.healthPanorama,
      careContext: parseCareContext(profile.careContext) ?? null,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    },
    consultations: summaries.map((row) => {
      const structured = parseStoredConsultationStructured(row.structured);
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        sourceType: row.sourceType,
        explanation: row.translatedExplanation,
        professionalName: structured.professionalName,
        specialty: structured.specialty,
        recommendations: structured.recommendations,
        attentionPoints: structured.attentionPoints,
        orientations: structured.orientations,
        originalText: row.originalText,
      };
    }),
    tasks: tasks.map((row) => ({
      id: row.id,
      title: row.title,
      type: row.type,
      isCompleted: row.isCompleted,
      scheduledTime: row.scheduledTime?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    journalEntries: journal.map((row) => {
      const display = journalBodyForDisplay(row);
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        source: row.source,
        text: display.text,
        declared: display.declared ?? null,
        domains: row.domains ?? null,
        triage: parseJournalTriage(row.triage),
      };
    }),
    dailyChecks: dailyChecks.map((row) => ({
      day: row.day.toISOString().slice(0, 10),
      waterMl: row.waterMl,
      sleepMinutes: row.sleepMinutes,
      sleepQuality: row.sleepQuality,
      urineColor: row.urineColor,
      bristolType: row.bristolType,
      stoolColor: row.stoolColor,
      activityMinutes: row.activityMinutes,
    })),
    careSchedule: careItems.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      dueAt: row.dueAt?.toISOString().slice(0, 10) ?? null,
      status: row.status,
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
    careTeam: members.map((row) => ({
      role: row.role,
      status: row.status,
      scopes: row.scopes,
      invitedEmail: row.invitedEmail,
      invitedName: row.invitedName,
    })),
    sharedWithProfessionals: sharedUpdates.map((row) => ({
      professionalName: row.professional.user.name,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export type DeleteHealthProfileResult =
  | { ok: true; deletedProfileId: string }
  | { ok: false; error: string };

/**
 * Elimina um perfil de saúde e os dados clínicos ligados a ele (cascade).
 * Bloqueia o perfil primário (titular) — esse só sai com a exclusão da conta
 * (guarda legal do prontuário, LGPD art. 16, I).
 */
export async function deleteHealthProfileCascade(
  healthProfileId: string,
  db: DataSubjectDb = prisma as unknown as DataSubjectDb,
): Promise<DeleteHealthProfileResult> {
  const profile = await db.healthProfile.findUnique({
    where: { id: healthProfileId },
    select: { id: true, isPrimary: true },
  });
  if (!profile) return { ok: false, error: "Perfil não encontrado." };
  if (profile.isPrimary) {
    return {
      ok: false,
      error:
        "O perfil principal não pode ser excluído aqui. Para remover tudo, exclua a conta em Privacidade.",
    };
  }
  await db.healthProfile.delete({ where: { id: profile.id } });
  return { ok: true, deletedProfileId: profile.id };
}
