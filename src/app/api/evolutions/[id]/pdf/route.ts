import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { authenticateRequest, extractBearerToken } from "@/lib/auth/request-auth";
import { enforceRateLimit, EVOLUTION_PDF_DOWNLOAD_RATE_LIMIT } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { isSafeStorageObjectPath } from "@/lib/document-share-link";
import {
  buildPatientExamDownloadName,
} from "@/lib/patient-exam-storage";
import { createEvolutionSignedUrl, evolutionStoragePathFromUrl } from "@/lib/evolution-storage";

/**
 * Leitura autenticada do PDF de uma evolução clínica (bucket `evolutions` privado).
 *
 * Autorização:
 *   - Profissional autenticado com perfil Intra User ativo e paciente no escopo
 *     do tenant (mesmo modelo da ficha / resumo clínico).
 *   - Paciente titular B2C: `Patient.authUserId === authUserId` (este endpoint
 *     é usado pelo app/PWA quando o PDF é baixado da ficha do paciente).
 *
 * Sem sessão → 401. Sem direito → 403. Sucesso → 302 para signed URL de 60 s.
 * O caminho do objeto vem do banco (nunca do cliente) e é validado contra
 * path traversal (`isSafeStorageObjectPath`).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: evolutionId } = await params;

  const bearer = extractBearerToken(request);
  const auth = await authenticateRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Não autenticado." },
      {
        status:
          auth.reason === "missing_credentials" || auth.reason === "invalid_token" ? 401 : 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  const dbUser = auth.ctx.dbUser;
  const rl = await enforceRateLimit(
    `evolution-pdf-file:${(auth.ctx.email ?? dbUser.id).toLowerCase()}`,
    EVOLUTION_PDF_DOWNLOAD_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações. Tente em instantes." },
      { status: 429 },
    );
  }

  const scope = await getPatientAccessScope();
  if (!scope || scope.denied || !scope.activeIntraUser) {
    return NextResponse.json(
      { error: "Selecione o perfil profissional para continuar." },
      { status: 403 },
    );
  }

  const evolution = await prisma.evolution.findFirst({
    where: {
      id: evolutionId,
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
      date: true,
      pdfUrl: true,
      patient: { select: { name: true } },
    },
  });

  if (!evolution) {
    return NextResponse.json({ error: "Evolução não encontrada." }, { status: 404 });
  }

  const objectPath = evolutionStoragePathFromUrl(evolution.pdfUrl);
  if (!objectPath || !isSafeStorageObjectPath(objectPath)) {
    return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });
  }

  const wantsDownload = request.nextUrl.searchParams.get("download") === "1";

  // Nome de download seguro — reutiliza o mesmo sanitizador dos exames.
  const dateLabel = evolution.date.toLocaleDateString("pt-BR").replace(/\//g, "-");
  const fileName = buildPatientExamDownloadName({
    title: `${dateLabel} ${evolution.patient.name}`.replace(/\//g, "-"),
    fileType: "application/pdf",
    storagePath: objectPath,
  });

  try {
    const signedUrl = await createEvolutionSignedUrl(
      objectPath,
      undefined,
      wantsDownload ? { fileName } : undefined,
    );
    if (!signedUrl) {
      return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });
    }
    const res = NextResponse.redirect(signedUrl, 302);
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  } catch (error) {
    logger.error("evolution/pdf-file: falha ao emitir signed URL", {
      feature: "evolutions/pdf",
      evolutionId,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Erro ao abrir a evolução." }, { status: 500 });
  }
}

export const runtime = "nodejs";
