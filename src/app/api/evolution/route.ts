import { NextRequest, NextResponse } from "next/server";
import { generateEvolution } from "@/app/actions/ai";

export async function POST(request: NextRequest) {
  try {
    // Receber FormData do frontend
    const formData = await request.formData();
    
    // Recuperar áudio
    const audioFile = formData.get('audio') as File | null;
    if (!audioFile) {
      return NextResponse.json(
        { error: "Áudio não fornecido" },
        { status: 400 }
      );
    }
    
    // Converter áudio para base64
    const audioArrayBuffer = await audioFile.arrayBuffer();
    const audioBuffer = Buffer.from(audioArrayBuffer);
    const audioBase64 = audioBuffer.toString('base64');
    
    // Recuperar todos os arquivos de exame
    const examFilesData = formData.getAll('examFiles') as File[];
    console.log(`📥 [DEBUG] Recebidos ${examFilesData.length} arquivo(s) de exame via FormData`);
    
    // Converter arquivos File para formato esperado por generateEvolution
    const processedExamFiles: { base64: string; mimeType: string; fileName: string }[] = [];
    
    for (const file of examFilesData) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const base64 = buffer.toString('base64');
        
        let mimeType = file.type || 'application/octet-stream';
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
    
    // Chamar generateEvolution com os dados processados
    const result = await generateEvolution(
      audioBase64,
      null,
      processedExamFiles.length > 0 ? processedExamFiles : undefined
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
