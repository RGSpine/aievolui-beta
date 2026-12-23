import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isSafeStorageObjectPath, verifyPatientExamShareToken } from "@/lib/document-share-link";
import { createPatientExamSignedUrl, resolveExamStoragePath } from "@/lib/patient-exam-storage";
import {
  enforceRateLimit,
  DOCUMENT_SHARE_REDIRECT_RATE_LIMIT,
} from "@/lib/rate-limit";

function clientIp(request: NextRequest): string {
  const xf = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xf) return xf;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

/**
 * Link partilhado de documento (ex.: WhatsApp): token HMAC de 60 dias → signed URL de 60 s.
 *
 * O app nunca expõe o objeto diretamente: quem tem o link recebe um 302 para uma
 * URL assinada de curta duração. Não há redirect aberto — o caminho vem do banco,
 * não do pedido (LGPD art. 46).
 */
export async function GET(request: NextRequest) {
  const ip = clientIp(request);
  const rl = await enforceRateLimit(`doc-share:${ip}`, DOCUMENT_SHARE_REDIRECT_RATE_LIMIT);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente mais tarde." },
      { status: 429 }
    );
  }

  const token = request.nextUrl.searchParams.get("t")?.trim();
  if (!token || token.length > 2048) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const parsed = verifyPatientExamShareToken(token);
  if (!parsed) {
    return NextResponse.json(
      { error: "Link inválido ou expirado." },
      { status: 400 }
    );
  }

  const exam = await prisma.patientExam.findUnique({
    where: { id: parsed.examId },
    select: { storagePath: true, fileUrl: true },
  });

  if (!exam) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }

  const objectPath = resolveExamStoragePath(exam);
  if (!objectPath || !isSafeStorageObjectPath(objectPath)) {
    console.error("[document-share] caminho de armazenamento inválido para exame", parsed.examId);
    return NextResponse.json({ error: "Não autorizado." }, { status: 400 });
  }

  const signedUrl = await createPatientExamSignedUrl(objectPath);
  if (!signedUrl) {
    return NextResponse.json({ error: "Documento indisponível." }, { status: 404 });
  }

  const res = NextResponse.redirect(signedUrl, 302);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
