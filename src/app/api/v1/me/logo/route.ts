import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  removeClinicLogoForUser,
  uploadClinicLogoForUser,
} from "@/lib/profile/clinic-logo";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

function logoError(message: string) {
  if (message.includes("Muitas alterações")) {
    return apiV1Error("RATE_LIMITED", message, 429);
  }
  if (message.includes("inválido") || message.includes("Selecione")) {
    return apiV1Error("INVALID_INPUT", message, 400);
  }
  return apiV1Error("LOGO_FAILED", message, 400);
}

/** Upload/substituição da logo do consultório (multipart `clinicLogo`). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/me/logo");
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiV1Error("INVALID_BODY", "FormData inválido.", 400);
  }

  const file = formData.get("clinicLogo");
  if (!file || !(file instanceof File) || file.size === 0) {
    return apiV1Error("INVALID_INPUT", "Selecione um arquivo de imagem.", 400);
  }

  const rateKey = auth.ctx.email ?? auth.ctx.dbUser.id;
  const result = await uploadClinicLogoForUser(auth.ctx.dbUser.id, rateKey, {
    buffer: Buffer.from(await file.arrayBuffer()),
    type: file.type || "image/png",
    name: file.name || "logo.png",
    size: file.size,
  });

  if (!result.success) return logoError(result.error);
  return apiV1Ok({ clinicLogoUrl: result.clinicLogoUrl });
}

/** Remove a logo do perfil. */
export async function DELETE(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/me/logo/delete");
  if (!auth.ok) return auth.response;

  const rateKey = auth.ctx.email ?? auth.ctx.dbUser.id;
  const result = await removeClinicLogoForUser(auth.ctx.dbUser.id, rateKey);
  if (!result.success) return logoError(result.error);
  return apiV1Ok({ clinicLogoUrl: null });
}
