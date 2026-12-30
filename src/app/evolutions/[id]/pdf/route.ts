import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { clinicalPatientWhere } from "@/lib/patient-clinical-scope";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import { enforceRateLimit, EVOLUTION_PDF_DOWNLOAD_RATE_LIMIT } from "@/lib/rate-limit";
import { resolveEvolutionPdfFileName } from "@/lib/evolution-pdf-download";
import { logger } from "@/lib/logger";
import { downloadPatientEvolutionPdf } from "@/app/actions/evolution-download";
import {
  createEvolutionSignedUrl,
  evolutionStoragePathFromUrl,
} from "@/lib/evolution-storage";

/**
 * Download do PDF da evolução como `attachment`.
 * O botão «Baixar» da ficha do paciente e o download automático pós-Nova-Evolução
 * passam por aqui: o browser recebe o ficheiro em vez de abrir o visualizador.
 * O nome do arquivo é sempre `evolucao-<paciente>-<data>.pdf` (nunca vem da query).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: evolutionId } = await params;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return NextResponse.json({ error: "Usuário não autenticado." }, { status: 401 });
  }

  const dbUser = await prisma.user.findFirst({
    where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
    select: { id: true },
  });
  if (!dbUser) {
    return NextResponse.json({ error: "Usuário não autenticado." }, { status: 401 });
  }

  const rl = await enforceRateLimit(`evolution-pdf-dl:${dbUser.id}`, EVOLUTION_PDF_DOWNLOAD_RATE_LIMIT);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente novamente em ${rl.resetIn}s.` },
      { status: 429, headers: { "Retry-After": String(rl.resetIn) } },
    );
  }

  const scope = await getPatientAccessScope();
  if (!scope || scope.denied || !scope.activeIntraUser) {
    return NextResponse.json({ error: "Perfil incompleto ou sem acesso." }, { status: 403 });
  }

  const evolution = await prisma.evolution.findFirst({
    where: {
      id: evolutionId,
      patient: {
        ...buildPatientScopeWhere(scope),
        ...clinicalPatientWhere,
      },
    },
    select: {
      id: true,
      date: true,
      content: true,
      pdfUrl: true,
      source: true,
      patient: {
        select: { name: true },
      },
    },
  });

  if (!evolution) {
    return NextResponse.json({ error: "Evolução não encontrada." }, { status: 404 });
  }

  const fileName = resolveEvolutionPdfFileName({
    patientName: evolution.patient.name,
    date: evolution.date,
  });

  try {
    let bytes: Buffer | null = null;

    // Nativa já gerada na Nova Evolução: reaproveita o ficheiro guardado.
    // Bucket `evolutions` é privado — resolve caminho interno/legado e emite
    // signed URL de 60 s para o servidor buscar o PDF.
    const storedPath = evolutionStoragePathFromUrl(evolution.pdfUrl);
    if (storedPath && evolution.source !== "IMPORTED") {
      const signed = await createEvolutionSignedUrl(storedPath);
      if (signed) {
        const stored = await fetch(signed);
        if (stored.ok) {
          bytes = Buffer.from(await stored.arrayBuffer());
        }
      }
    }

    if (!bytes) {
      if (!(evolution.content ?? "").trim()) {
        return NextResponse.json(
          { error: "Esta evolução não tem texto para gerar o PDF." },
          { status: 422 },
        );
      }
      const generated = await downloadPatientEvolutionPdf(evolution.id);
      if (!generated.success || !generated.pdfBase64) {
        return NextResponse.json(
          { error: generated.error ?? "Não foi possível gerar o PDF." },
          { status: 500 },
        );
      }
      bytes = Buffer.from(generated.pdfBase64, "base64");
    }

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("evolution/pdf: falha no download", {
      feature: "evolutions/pdf",
      evolutionId,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Erro ao baixar a evolução." }, { status: 500 });
  }
}

export const runtime = "nodejs";
