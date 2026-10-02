"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import { enforceRateLimit, PROFILE_LOGO_RATE_LIMIT } from "@/lib/rate-limit";
import { firstZodError } from "@/lib/marketplace/schemas";
import {
  canUseYieldManagement,
  YIELD_MANAGEMENT_PLAN_ERROR,
} from "@/lib/plan-limits";
import {
  geocodeAddress,
  writeProfessionalLocation,
} from "@/lib/marketplace/location";
import { scheduleMarketplaceSlotSync } from "@/lib/marketplace/marketplace-sync";
import { logger } from "@/lib/logger";

export type MarketplaceShowcaseData = {
  enabled: boolean;
  planAllowed: boolean;
  publicBio: string;
  publicHeadline: string;
  publicPhotoUrl: string | null;
  mapsUrl: string;
  officeAddress: string;
  city: string;
  neighborhood: string;
  state: string;
};

const mapsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .or(z.literal(""))
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        if (url.protocol !== "https:") return false;
        const host = url.hostname.replace(/^www\./, "");
        return (
          host === "maps.google.com" ||
          host === "google.com" ||
          host.endsWith(".google.com") ||
          host === "maps.app.goo.gl" ||
          host === "goo.gl" ||
          host === "openstreetmap.org" ||
          host.endsWith(".openstreetmap.org")
        );
      } catch {
        return false;
      }
    },
    { message: "Use um link https do Google Maps ou OpenStreetMap." },
  );

const showcaseSchema = z.object({
  publicBio: z.string().trim().max(1200).optional().or(z.literal("")),
  publicHeadline: z.string().trim().max(160).optional().or(z.literal("")),
  mapsUrl: mapsUrlSchema,
  officeAddress: z.string().trim().max(500).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  neighborhood: z.string().trim().max(80).optional().or(z.literal("")),
  state: z
    .string()
    .trim()
    .max(2)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v.toUpperCase() : "")),
});

async function getAuthProfessional(): Promise<{
  id: string;
  email: string;
  plan: string | null;
  isInfluencer: boolean;
  officeAddress: string | null;
  allowed: boolean;
} | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();
  if (error || !authUser?.email) return null;

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email }],
    },
    select: {
      id: true,
      email: true,
      plan: true,
      isInfluencer: true,
      officeAddress: true,
      isBlocked: true,
    },
  });
  if (!user || user.isBlocked) return null;

  return {
    id: user.id,
    email: user.email ?? authUser.email,
    plan: user.plan,
    isInfluencer: user.isInfluencer,
    officeAddress: user.officeAddress,
    allowed: canUseYieldManagement(user.plan, user.email, user.isInfluencer),
  };
}

export async function getMarketplaceShowcaseProfile(): Promise<
  | { success: true; data: MarketplaceShowcaseData }
  | { success: false; error: string }
> {
  const professional = await getAuthProfessional();
  if (!professional) {
    return { success: false, error: "Não autenticado." };
  }

  const profile = await prisma.professionalProfile.findUnique({
    where: { userId: professional.id },
    select: {
      publicBio: true,
      publicHeadline: true,
      publicPhotoUrl: true,
      mapsUrl: true,
      city: true,
      neighborhood: true,
      state: true,
      yieldManagementEnabled: true,
    },
  });

  return {
    success: true,
    data: {
      enabled: profile?.yieldManagementEnabled ?? false,
      planAllowed: professional.allowed,
      publicBio: profile?.publicBio ?? "",
      publicHeadline: profile?.publicHeadline ?? "",
      publicPhotoUrl: profile?.publicPhotoUrl ?? null,
      mapsUrl: profile?.mapsUrl ?? "",
      officeAddress: professional.officeAddress ?? "",
      city: profile?.city ?? "",
      neighborhood: profile?.neighborhood ?? "",
      state: profile?.state ?? "",
    },
  };
}

export async function saveMarketplaceShowcaseProfile(
  raw: unknown,
): Promise<
  | { success: true; data: MarketplaceShowcaseData }
  | { success: false; error: string; code?: "PLAN_REQUIRED" }
> {
  const parsed = showcaseSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const professional = await getAuthProfessional();
  if (!professional) {
    return { success: false, error: "Não autenticado." };
  }
  if (!professional.allowed) {
    return {
      success: false,
      error: YIELD_MANAGEMENT_PLAN_ERROR,
      code: "PLAN_REQUIRED",
    };
  }

  const rl = await enforceRateLimit(
    `marketplace-showcase:${professional.id}`,
    { maxRequests: 20, windowSeconds: 60 },
  );
  if (!rl.allowed) {
    return { success: false, error: `Muitas alterações. Tente em ${rl.resetIn}s.` };
  }

  const publicBio = parsed.data.publicBio
    ? sanitizeText(parsed.data.publicBio).slice(0, 1200)
    : null;
  const publicHeadline = parsed.data.publicHeadline
    ? sanitizeText(parsed.data.publicHeadline).slice(0, 160)
    : null;
  const mapsUrl = parsed.data.mapsUrl?.trim() || null;
  const officeAddress = parsed.data.officeAddress
    ? sanitizeText(parsed.data.officeAddress).slice(0, 500)
    : null;
  const city = parsed.data.city ? sanitizeText(parsed.data.city).slice(0, 80) : null;
  const neighborhood = parsed.data.neighborhood
    ? sanitizeText(parsed.data.neighborhood).slice(0, 80)
    : null;
  const state = parsed.data.state || null;

  try {
    const profile = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: professional.id },
        data: { officeAddress },
      });

      return tx.professionalProfile.upsert({
        where: { userId: professional.id },
        create: {
          userId: professional.id,
          publicBio,
          publicHeadline,
          mapsUrl,
          city,
          neighborhood,
          state,
        },
        update: {
          publicBio,
          publicHeadline,
          mapsUrl,
          city,
          neighborhood,
          state,
        },
        select: {
          id: true,
          publicBio: true,
          publicHeadline: true,
          publicPhotoUrl: true,
          mapsUrl: true,
          city: true,
          neighborhood: true,
          state: true,
          yieldManagementEnabled: true,
        },
      });
    });

    if (officeAddress && officeAddress.length >= 5) {
      const point = await geocodeAddress(officeAddress);
      if (point) {
        await writeProfessionalLocation(profile.id, point);
      }
    }

    scheduleMarketplaceSlotSync(professional.id);
    revalidatePath("/dashboard/profile");
    revalidatePath("/buscar");

    return {
      success: true,
      data: {
        enabled: profile.yieldManagementEnabled,
        planAllowed: true,
        publicBio: profile.publicBio ?? "",
        publicHeadline: profile.publicHeadline ?? "",
        publicPhotoUrl: profile.publicPhotoUrl ?? null,
        mapsUrl: profile.mapsUrl ?? "",
        officeAddress: officeAddress ?? "",
        city: profile.city ?? "",
        neighborhood: profile.neighborhood ?? "",
        state: profile.state ?? "",
      },
    };
  } catch (error) {
    logger.error("Falha ao salvar vitrine do profissional", {
      feature: "marketplace-showcase",
      error: error instanceof Error ? error.message : String(error),
    });
    return { success: false, error: "Não foi possível salvar a vitrine agora." };
  }
}

const photoMetaSchema = z.object({
  size: z.number().int().positive().max(2 * 1024 * 1024),
  type: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
});

export async function uploadMarketplacePublicPhoto(
  formData: FormData,
): Promise<
  | { success: true; publicPhotoUrl: string }
  | { success: false; error: string; code?: "PLAN_REQUIRED" }
> {
  const professional = await getAuthProfessional();
  if (!professional) {
    return { success: false, error: "Não autenticado." };
  }
  if (!professional.allowed) {
    return {
      success: false,
      error: YIELD_MANAGEMENT_PLAN_ERROR,
      code: "PLAN_REQUIRED",
    };
  }

  const rate = await enforceRateLimit(
    `marketplace-photo:${professional.email.toLowerCase()}`,
    PROFILE_LOGO_RATE_LIMIT,
  );
  if (!rate.allowed) {
    return { success: false, error: `Muitas alterações. Tente em ${rate.resetIn}s.` };
  }

  const file = formData.get("publicPhoto");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, error: "Selecione uma imagem." };
  }
  const meta = photoMetaSchema.safeParse({ size: file.size, type: file.type });
  if (!meta.success) {
    return {
      success: false,
      error: "Arquivo inválido: use PNG, JPEG, WebP ou GIF de até 2 MB.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const safeName = file.name.replace(/[^\w.\-]/g, "_").slice(0, 80);
  const path = `marketplace/${professional.id}-${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage.from("images").upload(path, buffer, {
    contentType: file.type || "image/png",
    upsert: false,
  });
  if (uploadError) {
    return { success: false, error: `Erro ao enviar foto: ${uploadError.message}` };
  }

  const { data: publicData } = supabase.storage.from("images").getPublicUrl(path);
  const publicPhotoUrl = publicData.publicUrl;

  await prisma.professionalProfile.upsert({
    where: { userId: professional.id },
    create: {
      userId: professional.id,
      publicPhotoUrl,
    },
    update: { publicPhotoUrl },
  });

  revalidatePath("/dashboard/profile");
  revalidatePath("/buscar");
  return { success: true, publicPhotoUrl };
}

export async function removeMarketplacePublicPhoto(): Promise<
  | { success: true }
  | { success: false; error: string; code?: "PLAN_REQUIRED" }
> {
  const professional = await getAuthProfessional();
  if (!professional) {
    return { success: false, error: "Não autenticado." };
  }
  if (!professional.allowed) {
    return {
      success: false,
      error: YIELD_MANAGEMENT_PLAN_ERROR,
      code: "PLAN_REQUIRED",
    };
  }

  await prisma.professionalProfile.updateMany({
    where: { userId: professional.id },
    data: { publicPhotoUrl: null },
  });
  revalidatePath("/dashboard/profile");
  revalidatePath("/buscar");
  return { success: true };
}
