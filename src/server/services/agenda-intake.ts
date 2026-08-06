import { z } from "zod";
import { AppointmentSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import {
  ALLOWED_AUDIO_MIME,
  ALLOWED_EXAM_MIME,
  MAX_AUDIO_BYTES,
  MAX_EXAM_BYTES,
  resolveAudioMime,
} from "@/lib/evolution-hybrid";
import { extractSchedulingIntent } from "@/lib/scheduling-ai-extract";
import { describeMissingCommandData } from "@/lib/scheduling-command-plan";
import { applySchedulingIntent } from "@/server/services/agenda-voice-commands";
import { canUseAgendaIntake } from "@/lib/plan-limits";
import type { DocumentsUserContext } from "@/server/services/clinical-documents";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import {
  type ActiveIntraUser,
  buildPatientScopeWhere,
} from "@/lib/intra-user/patient-scope";

const IntakeFormSchema = z.object({
  mode: z.enum(["audio", "image"]),
});

export type AgendaIntakeUser = Pick<
  DocumentsUserContext,
  "id" | "plan" | "email" | "sessionEmail" | "isInfluencer"
>;

export type AgendaIntakeResult =
  | {
      ok: true;
      /** Operação reconhecida no áudio/imagem: criar, remarcar ou desmarcar. */
      action: "create" | "reschedule" | "cancel" | null;
      created: Array<{ id: string; patientName: string; startAt: string; endAt: string }>;
      rescheduled: Array<{
        id: string;
        patientName: string;
        previousStartAt: string;
        startAt: string;
        endAt: string;
      }>;
      cancelled: Array<{ id: string; patientName: string; startAt: string }>;
      errors: string[];
      newPatientNames: string[];
      issues: Array<{
        message: string;
        suggestedSlots?: Array<{ startAt: string; endAt: string; label: string }>;
      }>;
      summary: string | null;
      confidenceOverall: number | null;
    }
  | { ok: false; error: string; status: number; summary?: string | null; confidenceOverall?: number | null };

export async function processAgendaIntakeForUser(
  user: AgendaIntakeUser,
  formData: FormData,
  options?: { activeIntraUser?: ActiveIntraUser | null },
): Promise<AgendaIntakeResult> {
  if (!canUseAgendaIntake(user.plan, user.email, user.isInfluencer)) {
    return {
      ok: false,
      status: 403,
      error:
        "Agenda por voz ou foto está disponível no plano Premiumfissional. Faça upgrade para continuar.",
    };
  }

  const parsedForm = IntakeFormSchema.safeParse({
    mode: formData.get("mode"),
  });
  if (!parsedForm.success) {
    return {
      ok: false,
      status: 400,
      error: parsedForm.error.issues.map((i) => i.message).join("; "),
    };
  }

  const { mode } = parsedForm.data;
  let audio: { base64: string; mimeType: string } | undefined;
  const images: Array<{ base64: string; mimeType: string }> = [];

  if (mode === "audio") {
    const audioFile = formData.get("audio");
    if (!(audioFile instanceof File) || audioFile.size === 0) {
      return { ok: false, status: 400, error: "Áudio não enviado." };
    }
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return { ok: false, status: 400, error: "Áudio excede 40 MB." };
    }
    const mime = resolveAudioMime(audioFile);
    if (!ALLOWED_AUDIO_MIME.has(mime)) {
      return { ok: false, status: 400, error: `Tipo de áudio não permitido: ${mime}` };
    }
    const buf = Buffer.from(await audioFile.arrayBuffer());
    audio = { base64: buf.toString("base64"), mimeType: mime };
  } else {
    const imageFile = formData.get("image");
    if (!(imageFile instanceof File) || imageFile.size === 0) {
      return { ok: false, status: 400, error: "Imagem não enviada." };
    }
    if (imageFile.size > MAX_EXAM_BYTES) {
      return { ok: false, status: 400, error: "Imagem excede 4 MB." };
    }
    let mime = (imageFile.type || "").split(";")[0].trim().toLowerCase();
    if (mime === "image/jpg") mime = "image/jpeg";
    if (!mime || mime === "application/octet-stream") {
      const lower = imageFile.name.toLowerCase();
      if (lower.endsWith(".pdf")) mime = "application/pdf";
      else if (lower.endsWith(".png")) mime = "image/png";
      else mime = "image/jpeg";
    }
    if (!ALLOWED_EXAM_MIME.has(mime)) {
      return { ok: false, status: 400, error: `Tipo de ficheiro não permitido: ${mime}` };
    }
    const buf = Buffer.from(await imageFile.arrayBuffer());
    images.push({ base64: buf.toString("base64"), mimeType: mime });
  }

  let activeIntraUser: ActiveIntraUser | null;
  if (options?.activeIntraUser !== undefined) {
    activeIntraUser = options.activeIntraUser;
  } else {
    const scope = await getPatientAccessScope();
    if (!scope || scope.denied) {
      return {
        ok: false,
        status: 403,
        error: "Selecione o perfil profissional para continuar.",
      };
    }
    activeIntraUser = scope.activeIntraUser;
  }

  const patientScopeWhere = buildPatientScopeWhere({
    tenantId: user.id,
    activeIntraUser,
  });

  const patients = await prisma.patient.findMany({
    where: { ...patientScopeWhere, ...clinicalPatientWhere },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const catalogServices = await prisma.professionalService.findMany({
    where: { userId: user.id, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, defaultPriceCents: true },
  });

  const extracted = await extractSchedulingIntent({
    patients,
    services: catalogServices,
    audio,
    images,
  });
  if (!extracted.ok) {
    return { ok: false, status: 502, error: extracted.error };
  }

  const model = extracted.data;
  if (model.action === "none") {
    return {
      ok: true,
      action: null,
      created: [],
      rescheduled: [],
      cancelled: [],
      errors: [],
      newPatientNames: [],
      issues: [],
      summary: model.transcriptOrSummary ?? "Nenhum agendamento identificado.",
      confidenceOverall: model.confidenceOverall,
    };
  }

  const source = mode === "audio" ? AppointmentSource.VOICE : AppointmentSource.OCR;

  const outcome = await applySchedulingIntent({
    professionalUserId: user.id,
    patients,
    model,
    source,
    catalogServices,
    activeIntraUser,
  });

  if (!outcome.plan.hasWork) {
    return {
      ok: false,
      status: 422,
      error: describeMissingCommandData(outcome.plan.action),
      summary: model.transcriptOrSummary,
      confidenceOverall: model.confidenceOverall,
    };
  }

  return {
    ok: true,
    action: outcome.plan.action,
    created: outcome.created.map((c) => ({
      id: c.id,
      patientName: c.patientName,
      startAt: c.startAt.toISOString(),
      endAt: c.endAt.toISOString(),
    })),
    rescheduled: outcome.rescheduled.map((r) => ({
      id: r.id,
      patientName: r.patientName,
      previousStartAt: r.previousStartAt.toISOString(),
      startAt: r.startAt.toISOString(),
      endAt: r.endAt.toISOString(),
    })),
    cancelled: outcome.cancelled.map((c) => ({
      id: c.id,
      patientName: c.patientName,
      startAt: c.startAt.toISOString(),
    })),
    errors: outcome.errors,
    newPatientNames: outcome.newPatientNames,
    issues: outcome.issues.map((issue) => ({
      message: issue.message,
      suggestedSlots: issue.suggestedSlots?.map((s) => ({
        startAt: s.startUtc.toISOString(),
        endAt: s.endUtc.toISOString(),
        label: s.label,
      })),
    })),
    summary: model.transcriptOrSummary ?? null,
    confidenceOverall: model.confidenceOverall ?? null,
  };
}
