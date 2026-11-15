import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase-server";
import { enforceRateLimit, PROFILE_LOGO_RATE_LIMIT } from "@/lib/rate-limit";

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export const logoFileMetaSchema = z.object({
  size: z.number().int().positive().max(LOGO_MAX_BYTES),
  type: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
});

export type ClinicLogoResult =
  | { success: true; clinicLogoUrl: string | null }
  | { success: false; error: string };

type LogoFileInput = {
  buffer: Buffer;
  type: string;
  name: string;
  size: number;
};

/** Upload ou substituição da logo (Storage `images/logos/…` + `User.clinicLogoUrl`). */
export async function uploadClinicLogoForUser(
  userId: string,
  rateLimitKey: string,
  file: LogoFileInput,
): Promise<ClinicLogoResult> {
  const rate = await enforceRateLimit(
    `profile-logo:${rateLimitKey.toLowerCase()}`,
    PROFILE_LOGO_RATE_LIMIT,
  );
  if (!rate.allowed) {
    return {
      success: false,
      error: `Muitas alterações de logo. Tente em ${rate.resetIn}s.`,
    };
  }

  const metaParsed = logoFileMetaSchema.safeParse({
    size: file.size,
    type: file.type,
  });
  if (!metaParsed.success) {
    return {
      success: false,
      error: "Arquivo inválido: use PNG, JPEG, WebP ou GIF de até 2 MB.",
    };
  }

  const safeName = file.name.replace(/[^\w.\-]/g, "_").slice(0, 80) || "logo.png";
  const logoPath = `logos/${userId}-${Date.now()}-${safeName}`;
  const supabase = createSupabaseAdminClient();

  const { error: uploadError } = await supabase.storage.from("images").upload(logoPath, file.buffer, {
    contentType: file.type || "image/png",
    upsert: false,
  });

  if (uploadError) {
    console.error("[uploadClinicLogoForUser]", uploadError);
    if (
      uploadError.message.includes("Bucket") ||
      uploadError.message.includes("not found")
    ) {
      return {
        success: false,
        error:
          "Bucket 'images' não encontrado no Supabase Storage. Crie o bucket no dashboard do Supabase.",
      };
    }
    return { success: false, error: `Erro ao enviar logo: ${uploadError.message}` };
  }

  const { data: publicData } = supabase.storage.from("images").getPublicUrl(logoPath);
  const clinicLogoUrl = publicData.publicUrl;

  await prisma.user.update({
    where: { id: userId },
    data: { clinicLogoUrl },
  });

  return { success: true, clinicLogoUrl };
}

/** Remove a logo do perfil (não apaga o ficheiro antigo no Storage). */
export async function removeClinicLogoForUser(
  userId: string,
  rateLimitKey: string,
): Promise<ClinicLogoResult> {
  const rate = await enforceRateLimit(
    `profile-logo:${rateLimitKey.toLowerCase()}`,
    PROFILE_LOGO_RATE_LIMIT,
  );
  if (!rate.allowed) {
    return {
      success: false,
      error: `Muitas alterações. Tente em ${rate.resetIn}s.`,
    };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { clinicLogoUrl: null },
  });

  return { success: true, clinicLogoUrl: null };
}
