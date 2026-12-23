import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { canAccessPatientDocumentsTab } from "@/lib/plan-limits";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { authenticateRequest, extractBearerToken } from "@/lib/auth/request-auth";
import { isSafeStorageObjectPath } from "@/lib/document-share-link";
import {
  PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
  buildPatientExamDownloadName,
  createPatientExamSignedUrl,
  resolveExamStoragePath,
} from "@/lib/patient-exam-storage";
import {
  enforceRateLimit,
  DOCUMENT_SHARE_REDIRECT_RATE_LIMIT,
} from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ examId: string }> };

/**
 * Acesso autenticado a um exame/documento da pasta (profissional).
 *
 * `?download=1` força o download: a signed URL de 60 s é emitida já com
 * `Content-Disposition: attachment`, então o arquivo sai do Storage direto para
 * o dispositivo do profissional — fora do nosso controle, sem manter uma cópia
 * baixável servida indefinidamente (LGPD art. 18, II e V).
 *
 * Sem esse parâmetro, devolve uma signed URL de 60 s para visualização.
 *
 * Auth: cookie de sessão (web) ou `Authorization: Bearer` / `?access_token=`
 * (app mobile, que só consegue `Linking.openURL`).
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { examId } = await params;

  // Regista o cookie se houver sessão web, mas aceita também Bearer (app mobile).
  const supabase = await createSupabaseServerClient();
  await supabase.auth.getUser();
  const bearer = extractBearerToken(request);

  const auth = await authenticateRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: auth.reason === "missing_credentials" || auth.reason === "invalid_token" ? 401 : 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const dbUser = auth.ctx.dbUser;

  const rl = await enforceRateLimit(
    `exam-file:${(auth.ctx.email ?? dbUser.id).toLowerCase()}`,
    DOCUMENT_SHARE_REDIRECT_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações. Tente em instantes." },
      { status: 429 },
    );
  }

  if (!canAccessPatientDocumentsTab(dbUser.plan, auth.ctx.email, dbUser.isInfluencer)) {
    return NextResponse.json({ error: "Acesso negado ao plano." }, { status: 403 });
  }

  const scope = await getPatientAccessScope();
  if (!scope || scope.denied) {
    return NextResponse.json(
      { error: "Selecione o perfil profissional para continuar." },
      { status: 403 },
    );
  }

  const exam = await prisma.patientExam.findFirst({
    where: {
      id: examId,
      patient: {
        ...clinicalPatientWhere,
        ...buildPatientScopeWhere({
          tenantId: dbUser.id,
          activeIntraUser: scope.activeIntraUser,
        }),
      },
    },
    select: {
      id: true,
      title: true,
      fileType: true,
      storagePath: true,
      fileUrl: true,
    },
  });

  if (!exam) {
    return NextResponse.json({ error: "Exame não encontrado." }, { status: 404 });
  }

  const objectPath = resolveExamStoragePath(exam);
  if (!objectPath || !isSafeStorageObjectPath(objectPath)) {
    return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });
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
    return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });
  }

  const res = NextResponse.redirect(signedUrl, 302);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
