import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import {
  getMarketplaceShowcaseProfessionals,
  getShowcaseProfessionOptions,
} from "@/lib/marketplace/showcase-data";
import { bookAgendaOpeningForPatient } from "@/lib/marketplace/showcase-agenda";
import { bookPublishedShowcaseSlot } from "@/app/actions/marketplace";
import {
  API_V1_READ_RATE_LIMIT,
  API_V1_WRITE_RATE_LIMIT,
  enforceRateLimit,
} from "@/lib/rate-limit";

const BookSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("opening"),
    profileId: z.string().trim().min(1).max(80),
    startAt: z.string().datetime(),
  }),
  z.object({
    type: z.literal("slot"),
    slotId: z.string().trim().min(1).max(80),
  }),
]);

/** Lista profissionais e horários da vitrine para o paciente logado. */
export async function GET(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/vitrine");
  if (!auth.ok) return auth.response;

  const profession = request.nextUrl.searchParams.get("profession")?.trim() || null;
  const day = request.nextUrl.searchParams.get("day")?.trim() || null;

  const [professionals, professions] = await Promise.all([
    getMarketplaceShowcaseProfessionals({
      audience: "patient",
      search: {
        profession,
        specialty: null,
        region: null,
        city: null,
        neighborhood: null,
        day,
        time: null,
        radiusKm: null,
        latitude: null,
        longitude: null,
      },
    }),
    getShowcaseProfessionOptions(),
  ]);

  return apiV1Ok({
    profileComplete: auth.ctx.profileComplete,
    professions,
    professionals: professionals.map((pro) => ({
      profileId: pro.profileId,
      name: pro.name,
      organizationLabel: pro.organizationLabel,
      profession: pro.profession,
      publicHeadline: pro.publicHeadline,
      averagePrice: pro.averagePrice,
      city: pro.city,
      state: pro.state,
      neighborhood: pro.neighborhood,
      specialties: pro.specialties.slice(0, 5),
      agendaOpen: pro.agendaOpen,
      openings: pro.openings.slice(0, 8),
      slots: pro.slots.slice(0, 8).map((slot) => ({
        id: slot.id,
        datetime: slot.datetime,
        endAt: slot.endAt,
        yieldActive: slot.yieldActive,
        effectivePrice: slot.effectivePrice,
      })),
    })),
  });
}

/** Marca horário livre da agenda ou slot publicado (yield/oferta). */
export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_WRITE_RATE_LIMIT, "api/v1/patient/vitrine/book");
  if (!auth.ok) return auth.response;

  if (!auth.ctx.profileComplete) {
    return apiV1Error(
      "PROFILE_INCOMPLETE",
      "Complete telefone e data de nascimento no site antes de marcar.",
      403,
    );
  }

  const rl = await enforceRateLimit(`showcase-agenda-book:${auth.ctx.patientId}`, {
    maxRequests: 8,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return apiV1Error("RATE_LIMITED", `Muitas marcações. Tente em ${rl.resetIn}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = BookSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", "Horário inválido.", 400);
  }

  if (parsed.data.type === "opening") {
    const result = await bookAgendaOpeningForPatient({
      profileId: parsed.data.profileId,
      startAt: new Date(parsed.data.startAt),
      patientId: auth.ctx.patientId,
      patientName: auth.ctx.patientName,
      email: auth.ctx.email,
      phone: auth.ctx.phone,
    });
    if (!result.success) {
      return apiV1Error("BOOKING_FAILED", result.error, 400);
    }
    return apiV1Ok({ booked: true as const, type: "opening" as const });
  }

  const result = await bookPublishedShowcaseSlot({ slotId: parsed.data.slotId });
  if (!result.success) {
    return apiV1Error("BOOKING_FAILED", result.error, 400);
  }
  return apiV1Ok({ booked: true as const, type: "slot" as const });
}
