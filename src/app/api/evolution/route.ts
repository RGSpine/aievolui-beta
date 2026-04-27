import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateEvolution, reviseEvolutionContent } from "@/app/actions/ai";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { checkRateLimit, AI_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { canAnalyzeImages, canUseVisionInDocumentMerge } from "@/lib/plan-limits";

/**
 * Tempo máximo de execução da função (processar FormData + IA), não a duração da gravação no browser.
 * Alinhado ao pior caso com áudio longo (ex.: PRO 120 min) + exames; teto Hobby Vercel costuma ser 300s.
 */
export const maxDuration = 300;

const ALLOWED_AUDIO_MIME = new Set(["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-m4a"]);
const ALLOWED_EXAM_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);
/** Teto do ficheiro de áudio no upload; alinhar com `bodySizeLimit` e memória (buffer + base64 na rota). */
const MAX_AUDIO_BYTES = 40 * 1024 * 1024; // 40 MB
/** Corpo total do POST (FormData) pode ter teto na infra; `next.config` aumenta `bodySizeLimit` em paralelo. */
const MAX_EXAM_BYTES = 4 * 1024 * 1024;    // 4 MB por ficheiro
const MAX_EXAM_FILES = 5;

const EvolutionFormSchema = z.object({
  mergeMode: z.boolean().default(false),
  revisionMode: z.boolean().default(false),
  existingContent: z.string().max(200_000).optional().nullable(),
  revisionContent: z.string().max(200_000).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    // ========== AUTENTICAÇÃO OBRIGATÓRIA ==========
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      logger.warn("API evolution: acesso não autenticado bloqueado", { feature: "api/evolution" });
      return NextResponse.json(
        { error: "Não autenticado. Faça login para continuar." },
        { status: 401 }
      );
    }

    // ========== RATE LIMITING ==========
    const rateLimitResult = checkRateLimit(
      `evolution:${authUser.email}`,
      AI_GENERATION_RATE_LIMIT
    );
    if (!rateLimitResult.allowed) {
      logger.warn("API evolution: rate limit excedido", {
        feature: "api/evolution",
        email: authUser.email.slice(0, 3) + "***",
      });
      return NextResponse.json(
        { error: `Muitas requisições. Tente novamente em ${rateLimitResult.resetIn}s.` },
        { status: 429 }
      );
    }
    // ===============================================

    // Receber e validar FormData
    const formData = await request.formData();

    const parsedForm = EvolutionFormSchema.safeParse({
      mergeMode: formData.get('mergeMode') === 'true',
      revisionMode: formData.get('revisionMode') === 'true',
      existingContent: formData.get('existingContent') as string | null,
      revisionContent: formData.get('revisionContent') as string | null,
    });
    if (!parsedForm.success) {
      return NextResponse.json(
        { error: parsedForm.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }
    const { mergeMode, revisionMode, existingContent, revisionContent } = parsedForm.data;

    // Modo de revisão: apenas organiza o texto existente
    if (revisionMode && revisionContent) {
      console.log(`📝 [DEBUG] Modo REVISÃO - organizando texto existente`);
      const result = await reviseEvolutionContent(revisionContent);
      
      if ('error' in result) {
        return NextResponse.json({ error: result.error }, { status: 500 });
      }
      
      return NextResponse.json(result);
    }
    
    // Recuperar e validar áudio (opcional)
    const audioFile = formData.get('audio') as File | null;
    let audioBase64: string | null = null;
    let audioMimeForModel: string | null = null;

    if (audioFile && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json({ error: "Arquivo de áudio excede o limite de 40 MB." }, { status: 400 });
      }
      const baseMime = (audioFile.type || "").split(";")[0].trim().toLowerCase();
      let resolvedMime = baseMime;
      if (!resolvedMime || !ALLOWED_AUDIO_MIME.has(resolvedMime)) {
        const name = (audioFile.name || "").toLowerCase();
        if (name.endsWith(".webm")) resolvedMime = "audio/webm";
        else if (name.endsWith(".wav")) resolvedMime = "audio/wav";
        else if (name.endsWith(".mp3")) resolvedMime = "audio/mpeg";
        else if (name.endsWith(".m4a") || name.endsWith(".mp4")) resolvedMime = "audio/mp4";
        else if (name.endsWith(".ogg")) resolvedMime = "audio/ogg";
        else resolvedMime = "audio/webm";
      }
      if (!ALLOWED_AUDIO_MIME.has(resolvedMime)) {
        return NextResponse.json(
          { error: `Tipo de áudio não permitido: ${audioFile.type || resolvedMime}` },
          { status: 400 },
        );
      }
      audioMimeForModel = resolvedMime;
      const audioArrayBuffer = await audioFile.arrayBuffer();
      const audioBuffer = Buffer.from(audioArrayBuffer);
      audioBase64 = audioBuffer.toString('base64');
    }

    // Recuperar e validar arquivos de exame
    const examFilesData = formData.getAll('examFiles') as File[];
    if (examFilesData.length > MAX_EXAM_FILES) {
      return NextResponse.json(
        { error: `Máximo de ${MAX_EXAM_FILES} arquivos de exame por requisição.` },
        { status: 400 }
      );
    }
    for (const f of examFilesData) {
      if (f.size > MAX_EXAM_BYTES) {
        return NextResponse.json({ error: `Arquivo "${f.name}" excede o limite de 4 MB.` }, { status: 400 });
      }
      const rawMime = (f.type || "").split(";")[0].trim().toLowerCase();
      const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      if (normalizedMime && !ALLOWED_EXAM_MIME.has(normalizedMime)) {
        return NextResponse.json({ error: `Tipo de arquivo não permitido: ${f.type || "desconhecido"}` }, { status: 400 });
      }
    }
    console.log(`📥 [DEBUG] Recebidos ${examFilesData.length} arquivo(s) de exame via FormData`);

    // PRO: análise multimodal na evolução; mergeMode + STARTER+: anexos na geração de documentos (capturas de pagamento, etc.)
    let planAllowsImageAnalysis = true;
    if (examFilesData.length > 0) {
      const dbUser = await prisma.user.findFirst({
        where: { OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }] },
        select: { plan: true, email: true, isInfluencer: true },
      });
      if (dbUser) {
        const proVision = canAnalyzeImages(dbUser.plan, dbUser.email, dbUser.isInfluencer);
        const mergeVision =
          mergeMode &&
          canUseVisionInDocumentMerge(dbUser.plan, dbUser.email, dbUser.isInfluencer);
        const allowedVision = proVision || mergeVision;
        if (!allowedVision) {
          planAllowsImageAnalysis = false;
          if (!audioBase64) {
            return NextResponse.json(
              {
                error: mergeMode
                  ? "Para anexar ficheiros e a IA interpretar no rascunho do documento é necessário plano STARTER ou superior."
                  : "A análise de exames por IA é exclusiva do plano PRO. Faça upgrade para usar esta funcionalidade.",
              },
              { status: 403 }
            );
          }
          console.log(`⚠️ [DEBUG] Plano não permite visão neste fluxo — exames ignorados, processando apenas áudio`);
        }
      }
    }
    
    // Validar: precisa ter áudio OU exames (pelo menos um)
    if (!audioBase64 && examFilesData.length === 0) {
      return NextResponse.json(
        { error: "Forneça um áudio ou pelo menos um arquivo de exame" },
        { status: 400 }
      );
    }
    
    // Converter arquivos File para formato esperado por generateEvolution
    const processedExamFiles: { base64: string; mimeType: string; fileName: string }[] = [];
    
    for (const file of examFilesData) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const base64 = buffer.toString('base64');
        
        let mimeType = (file.type || "").split(";")[0].trim();
        if (mimeType.toLowerCase() === "image/jpg") {
          mimeType = "image/jpeg";
        }
        if (!mimeType || mimeType === 'application/octet-stream') {
          // Detectar mimeType pela extensão
          const fileName = file.name.toLowerCase();
          if (fileName.endsWith('.pdf')) {
            mimeType = 'application/pdf';
          } else if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) {
            mimeType = 'image/jpeg';
          } else if (fileName.endsWith('.png')) {
            mimeType = 'image/png';
          } else {
            mimeType = 'image/jpeg'; // Default
          }
        }
        
        processedExamFiles.push({
          base64,
          mimeType,
          fileName: file.name,
        });
        
        console.log(`✅ [SUCESSO] Arquivo processado: ${file.name} (${mimeType}, ${buffer.length} bytes)`);
      } catch (error) {
        console.error(`❌ [ERRO] processando arquivo ${file.name}:`, error instanceof Error ? error.message : String(error));
        // Continuar processamento mesmo se um arquivo falhar
      }
    }
    
    console.log(`📤 [DEBUG] Enviando ${processedExamFiles.length} arquivo(s) processado(s) para generateEvolution`);
    
    // Chamar generateEvolution — exames só passam para IA se o plano permitir
    const examFilesForAI = planAllowsImageAnalysis && processedExamFiles.length > 0 ? processedExamFiles : undefined;
    const result = await generateEvolution(
      audioBase64,
      null,
      examFilesForAI,
      mergeMode && existingContent ? existingContent : undefined,
      audioMimeForModel,
    );
    
    // Verificar se houve erro
    if ('error' in result) {
      return NextResponse.json(
        { error: result.error },
        { status: 500 }
      );
    }
    
    // Retornar resultado
    return NextResponse.json(result);
  } catch (error) {
    console.error("❌ [ERRO] na rota /api/evolution:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Erro desconhecido ao processar evolução",
      },
      { status: 500 }
    );
  }
}
