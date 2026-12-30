import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/request-auth";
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
 * Acesso autenticado a um exame/documento da pasta do paciente.
 *
 * Autorização (dois caminhos, fail-closed — ver
 * `src/lib/patient-exam-authorization.ts`):
 *   1) Paciente titular (B2C).
 *   2) Profissional do tenant (plano + Intra User + escopo).
 *
 * `?download=1` força o download: a signed URL de 60 s é emitida já com
 * `Content-Disposition: attachment` (LGPD art. 18, II e V).
 *
 * Auth: cookie de sessão (web) ou `Authorization: Bearer` (app mobile — ver
 * `POST /api/patient-exams/[examId]/file-link`, que devolve a signed URL em JSON).
 * JWT em query string (`?access_token=`) não é aceito.
 *
 * Toda entrega autorizada gera um registro em `PatientExamAccessLog`
 * (quem, qual arquivo, quando — LGPD art. 37 e art. 46).
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { examId } = await params;

  let auth;
  try {
    auth = await authenticateRequest(request);
  } catch (error) {
    // Falha de validação do token (ex.: Supabase indisponível) → fail-closed.
    console.error("[exam-file] authenticateRequest:", error);
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!auth.ok) {
    return NextResponse.json(
      { error: "Não autenticado." },
      {
        status:
          auth.reason === "missing_credentials" || auth.reason === "invalid_token" ? 401 : 403,
        headers: NO_STORE,
      },
    );
  }

  const dbUser = auth.ctx.dbUser;
  const actorAuthUserId = auth.ctx.authUserId;
  const actorEmail = auth.ctx.email;

  const rl = await enforceRateLimit(
    `exam-file:${(actorEmail ?? actorAuthUserId).toLowerCase()}`,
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
    // 403 para sessão válida sem direito — não devolve 404 com existência.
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

  // Download: a signed URL já leva `Content-Disposition: attachment` assinado, então
  // basta um único 302 — o arquivo sai do Storage direto para o dispositivo.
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
      ? {
          actorUserId: actor.actorUserId,
          actorTenantId: actor.actorTenantId,
        }
      : { actorAuthUserId: actor.actorAuthUserId }),
  });

  const res = NextResponse.redirect(signedUrl, 302);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
