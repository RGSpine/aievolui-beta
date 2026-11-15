import type { NextRequest } from "next/server";
import {
  deleteUserDocumentTemplate,
  uploadUserDocumentTemplate,
} from "@/app/actions/generated-documents";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { listUserDocumentTemplatesForUser } from "@/server/services/clinical-documents";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

/** Modelos de documento do profissional. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/documents/templates",
  );
  if (!auth.ok) return auth.response;

  const templates = await listUserDocumentTemplatesForUser(auth.ctx.dbUser.id);
  return apiV1Ok({ templates });
}

/**
 * Upload de modelo (PDF/imagem) — FormData:
 * `documentType`, `file`, `label?`
 */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/documents/templates/upload",
  );
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiV1Error("INVALID_FORM", "FormData inválido.", 400);
  }

  const result = await uploadUserDocumentTemplate(formData);
  if (!result.success) {
    return apiV1Error("TEMPLATE_UPLOAD_FAILED", result.error ?? "Falha no upload.", 400);
  }
  const templates = await listUserDocumentTemplatesForUser(auth.ctx.dbUser.id);
  return apiV1Ok({ templates });
}

/** Remove modelo (`?id=`). */
export async function DELETE(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/documents/templates/delete",
  );
  if (!auth.ok) return auth.response;

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return apiV1Error("INVALID_QUERY", "Informe id do modelo.", 400);
  }

  const result = await deleteUserDocumentTemplate(id);
  if (!result.success) {
    return apiV1Error("TEMPLATE_DELETE_FAILED", result.error ?? "Falha ao remover.", 400);
  }
  return apiV1Ok({ id });
}
