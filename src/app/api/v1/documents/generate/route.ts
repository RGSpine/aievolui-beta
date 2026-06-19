import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  buildDocumentsUserContext,
  generateClinicalDocumentForUser,
} from "@/server/services/clinical-documents";
import { DOCUMENT_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";

export const maxDuration = 120;

/** Gera documento clínico (PDF) a partir de rascunho + IA. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    DOCUMENT_GENERATION_RATE_LIMIT,
    "api/v1/documents/generate",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const result = await generateClinicalDocumentForUser(
    buildDocumentsUserContext(auth.ctx),
    body,
  );

  if (!result.success) {
    return apiV1Error(
      "quotaExceeded" in result && result.quotaExceeded
        ? "QUOTA_EXCEEDED"
        : "DOCUMENT_GENERATION_FAILED",
      result.error,
      "quotaExceeded" in result && result.quotaExceeded ? 403 : 400,
    );
  }

  return apiV1Ok({
    fileName: result.fileName,
    publicUrl: result.publicUrl,
    shareUrl: result.shareUrl,
    examId: result.examId,
    emailSent: result.emailSent,
    /** Base64 do PDF — omitir em clientes que só precisam da URL pública. */
    pdfBase64: result.pdfBase64,
  });
}
