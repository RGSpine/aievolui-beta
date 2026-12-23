import { ESTER_PREMIUM_ERROR } from "@/lib/clinical-chat/ester-branding";
import {
  CHAT_HISTORY_MESSAGES,
  CHAT_RETENTION_MONTHS,
  CHAT_STORED_MESSAGES_MAX,
} from "@/lib/clinical-chat/constants";
import {
  sanitizeClinicalChatCitations,
  type ClinicalChatCitation,
} from "@/lib/clinical-chat/citations";
import { getClinicalChatEvidenceQuota } from "@/lib/clinical-chat/evidence-quota";
import { pruneClinicalChatMessages } from "@/lib/clinical-chat/retention";
import type { ActiveIntraUser } from "@/lib/intra-user/patient-scope";
import { scopedPatientWhereOrEmpty } from "@/lib/intra-user/patient-scope";
import { logger } from "@/lib/logger";
import { canUsePatientClinicalChat } from "@/lib/plan-limits";
import { prisma } from "@/lib/prisma";

export type ClinicalChatApiUser = {
  id: string;
  plan: string | null;
  email: string | null;
  isInfluencer: boolean;
};

export type ClinicalChatPatientDto = {
  id: string;
  name: string;
  evolutionCount: number;
  lastVisit: string | null;
  clinicalSummary: string | null;
};

export type ClinicalChatMessageDto = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: ClinicalChatCitation[];
};

export type ClinicalChatQuotaDto = {
  usedThisMonth: number;
  limitThisMonth: number | null;
  remaining: number | null;
  unlimited: boolean;
};

type ServiceFail = { ok: false; status: number; code: string; error: string };

function premiumDenied(user: ClinicalChatApiUser): ServiceFail | null {
  if (!canUsePatientClinicalChat(user.plan, user.email, user.isInfluencer)) {
    return { ok: false, status: 403, code: "PLAN_REQUIRED", error: ESTER_PREMIUM_ERROR };
  }
  return null;
}

function patientScope(userId: string, activeIntraUser: ActiveIntraUser) {
  return scopedPatientWhereOrEmpty(userId, {
    activeIntraUser,
    denied: false,
  });
}

export async function listClinicalChatPatientsForApi(
  user: ClinicalChatApiUser,
  activeIntraUser: ActiveIntraUser,
): Promise<{ ok: true; patients: ClinicalChatPatientDto[] } | ServiceFail> {
  const denied = premiumDenied(user);
  if (denied) return denied;

  try {
    const rows = await prisma.patient.findMany({
      where: {
        ...patientScope(user.id, activeIntraUser),
        evolutions: { some: {} },
      },
      select: {
        id: true,
        name: true,
        lastVisit: true,
        clinicalSummary: true,
        _count: { select: { evolutions: true } },
      },
      orderBy: { name: "asc" },
    });

    return {
      ok: true,
      patients: rows.map((p) => ({
        id: p.id,
        name: p.name,
        evolutionCount: p._count.evolutions,
        lastVisit: p.lastVisit?.toISOString() ?? null,
        clinicalSummary: p.clinicalSummary,
      })),
    };
  } catch (error) {
    logger.error("clinical-chat-api list", {
      feature: "api/v1/clinical-chat",
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, status: 500, code: "CHAT_LIST_FAILED", error: "Erro ao carregar pacientes." };
  }
}

export async function getClinicalChatSessionForApi(
  user: ClinicalChatApiUser,
  activeIntraUser: ActiveIntraUser,
  patientId: string,
): Promise<
  | {
      ok: true;
      patient: { id: string; name: string; evolutionCount: number };
      messages: ClinicalChatMessageDto[];
      sessionId: string | null;
      meta: {
        aiContextMessageLimit: number;
        storedMessageLimit: number;
        retentionMonths: number;
        messageCount: number;
      };
    }
  | ServiceFail
> {
  const denied = premiumDenied(user);
  if (denied) return denied;

  try {
    const patient = await prisma.patient.findFirst({
      where: { ...patientScope(user.id, activeIntraUser), id: patientId },
      select: {
        id: true,
        name: true,
        _count: { select: { evolutions: true } },
      },
    });
    if (!patient) {
      return { ok: false, status: 404, code: "PATIENT_NOT_FOUND", error: "Paciente não encontrado." };
    }
    if (patient._count.evolutions < 1) {
      return {
        ok: false,
        status: 400,
        code: "NO_EVOLUTIONS",
        error: "Paciente sem evoluções registradas.",
      };
    }

    const session = await prisma.patientChatSession.findUnique({
      where: { userId_patientId: { userId: user.id, patientId } },
      select: { id: true },
    });

    if (session?.id) {
      await pruneClinicalChatMessages(session.id);
    }

    const storedMessages = session?.id
      ? await prisma.patientChatMessage.findMany({
          where: { sessionId: session.id },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
            citations: true,
          },
        })
      : [];

    const messages: ClinicalChatMessageDto[] = storedMessages.map((m) => ({
      id: m.id,
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
      createdAt: m.createdAt.toISOString(),
      citations:
        m.role === "assistant" ? sanitizeClinicalChatCitations(m.citations) : undefined,
    }));

    return {
      ok: true,
      patient: {
        id: patient.id,
        name: patient.name,
        evolutionCount: patient._count.evolutions,
      },
      messages,
      sessionId: session?.id ?? null,
      meta: {
        aiContextMessageLimit: CHAT_HISTORY_MESSAGES,
        storedMessageLimit: CHAT_STORED_MESSAGES_MAX,
        retentionMonths: CHAT_RETENTION_MONTHS,
        messageCount: messages.length,
      },
    };
  } catch (error) {
    logger.error("clinical-chat-api session", {
      feature: "api/v1/clinical-chat",
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, status: 500, code: "CHAT_SESSION_FAILED", error: "Erro ao carregar conversa." };
  }
}

export async function clearClinicalChatSessionForApi(
  user: ClinicalChatApiUser,
  activeIntraUser: ActiveIntraUser,
  patientId: string,
): Promise<{ ok: true } | ServiceFail> {
  const denied = premiumDenied(user);
  if (denied) return denied;

  try {
    const owned = await prisma.patient.findFirst({
      where: { ...patientScope(user.id, activeIntraUser), id: patientId },
      select: { id: true },
    });
    if (!owned) {
      return { ok: false, status: 404, code: "PATIENT_NOT_FOUND", error: "Paciente não encontrado." };
    }

    await prisma.patientChatSession.deleteMany({
      where: { userId: user.id, patientId },
    });

    return { ok: true };
  } catch (error) {
    logger.error("clinical-chat-api clear", {
      feature: "api/v1/clinical-chat",
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, status: 500, code: "CHAT_CLEAR_FAILED", error: "Erro ao iniciar nova conversa." };
  }
}

export async function getClinicalChatQuotaForApi(
  user: ClinicalChatApiUser,
): Promise<{ ok: true; quota: ClinicalChatQuotaDto } | ServiceFail> {
  const denied = premiumDenied(user);
  if (denied) return denied;

  try {
    const quota = await getClinicalChatEvidenceQuota(user.id, user.email, user.isInfluencer, user.plan);
    return { ok: true, quota };
  } catch (error) {
    logger.error("clinical-chat-api quota", {
      feature: "api/v1/clinical-chat",
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return {
      ok: false,
      status: 500,
      code: "CHAT_QUOTA_FAILED",
      error: "Erro ao carregar cota de evidências.",
    };
  }
}
