import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, extractBearerToken } from "@/lib/auth/request-auth";
import { isSafeStorageObjectPath } from "@/lib/document-share-link";
import {
  PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
  buildPatientExamDownloadName,
  createPatientExamSignedUrl,
  resolveExamStoragePath,
} from "@/lib/patient-exam-storage";
import { logPatientExamAccess } from "@/lib/patient-exam-access-log";
import { authorizeExamAccess } from "@/lib/patient-exam-authorization";
import {
  enforceRateLimit,
  DOCUMENT_SHARE_REDIRECT_RATE_LIMIT,
} from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ examId: string }> };

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * Emite uma signed URL de curta duração (60 s) para um exame, em JSON.
 *
 * Pensado para clientes nativos que conseguem enviar headers mas não seguem
 * cookies nem querem expor o JWT na query string (o antigo `?access_token=`
 * em `Linking.openURL`). A signed URL devolvida só é válida por
 * `PATIENT_EXAM_SIGNED_URL_TTL_SECONDS` e é auditada como `exam_file`.
 *
 * Auth: `Authorization: Bearer <jwt>` obrigatório (cookie é rejeitado aqui
 * para não transformar a rota em vetor CSRF a partir do browser).
 *
 * Query: `?download=1` → URL assinada com `Content-Disposition: attachment`.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const { examId } = await params;

  if (!extractBearerToken(request)) {
    return NextResponse.json(
      { error: "Autenticação Bearer obrigatória." },
      { status: 401, headers: NO_STORE },
    );
  }

  let auth;
  try {
    auth = await authenticateRequest(request);
  } catch (error) {
    console.error("[exam-file-link] authenticateRequest:", error);
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!auth.ok || auth.method !== "bearer") {
    return NextResponse.json(
      { error: "Não autenticado." },
      {
        status:
          !auth.ok &&
          (auth.reason === "missing_credentials" || auth.reason === "invalid_token")
            ? 401
            : 403,
        headers: NO_STORE,
      },
    );
  }

  const dbUser = auth.ctx.dbUser;
  const actorAuthUserId = auth.ctx.authUserId;
  const actorEmail = auth.ctx.email;

  const rl = await enforceRateLimit(
    `exam-file-link:${(actorEmail ?? actorAuthUserId).toLowerCase()}`,
    DOCUMENT_SHARE_REDIRECT_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações. Tente em instantes." },
      { status: 429, headers: NO_STORE },
    );
  }

  const authorization = await authorizeExamAccess(
    {
      authUserId: actorAuthUserId,
      dbUserId: dbUser.id,
      email: actorEmail,
      plan: dbUser.plan,
      isInfluencer: dbUser.isInfluencer,
    },
    examId,
  );
  if (!authorization) {
    return NextResponse.json(
      { error: "Exame não encontrado ou acesso negado." },
      { status: 403, headers: NO_STORE },
    );
  }

  const { exam, actor } = authorization;
  const objectPath = resolveExamStoragePath(exam);
  if (!objectPath || !isSafeStorageObjectPath(objectPath)) {
    return NextResponse.json(
      { error: "Arquivo indisponível." },
      { status: 404, headers: NO_STORE },
    );
  }

  const wantsDownload = request.nextUrl.searchParams.get("download") === "1";

  const signedUrl = await createPatientExamSignedUrl(
    objectPath,
    PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
    wantsDownload ? { fileName: buildPatientExamDownloadName(exam) } : undefined,
  );
  if (!signedUrl) {
    return NextResponse.json(
      { error: "Arquivo indisponível." },
      { status: 404, headers: NO_STORE },
    );
  }

  await logPatientExamAccess({
    examId: exam.id,
    patientId: exam.patientId,
    storagePath: objectPath,
    context: "exam_file",
    download: wantsDownload,
    request,
    ...(actor.kind === "professional"
      ? { actorUserId: actor.actorUserId, actorTenantId: actor.actorTenantId }
      : { actorAuthUserId: actor.actorAuthUserId }),
  });

  return NextResponse.json(
    {
      url: signedUrl,
      expiresInSeconds: PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
      fileName: buildPatientExamDownloadName(exam),
      mimeType: exam.fileType,
    },
    { status: 200, headers: NO_STORE },
  );
}
