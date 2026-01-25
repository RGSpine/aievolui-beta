"use server";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "@/lib/prisma";

export interface ExtractedPatientData {
  nome: string;
  idade: string;
  queixa: string;
  diagnostico: string;
  conduta: string;
  transcricao_corrigida: string;
  technicalTranscription?: string; // Transcrição técnica (evolução)
  examsAnalysis?: string; // Análise de exames complementares
}

export async function generateEvolution(
  audioBase64: string | null, // Agora pode ser null para processar apenas exames
  examFile?: { base64: string; mimeType: string; fileName: string } | null,
  examFiles?: { base64: string; mimeType: string; fileName: string }[] | string[]
): Promise<ExtractedPatientData & { patientMessage?: string } | { error: string }> {
  try {
    // APP SEM LOGIN: Não requer autenticação

    // LOG DE DIAGNÓSTICO: Verificar dados recebidos
    console.log("🔍 [DEBUG] INICIANDO GERAÇÃO. Dados recebidos em examFiles:", JSON.stringify(examFiles, null, 2));
    console.log("🔍 [DEBUG] Tipo de examFiles:", typeof examFiles);
    console.log("🔍 [DEBUG] examFiles é array?", Array.isArray(examFiles));
    if (examFiles && Array.isArray(examFiles)) {
      console.log("🔍 [DEBUG] Tamanho do array examFiles:", examFiles.length);
      examFiles.forEach((item, idx) => {
        console.log(`🔍 [DEBUG] examFiles[${idx}]:`, typeof item, Array.isArray(item) ? "(array)" : "", item instanceof Object ? JSON.stringify(item).substring(0, 100) : String(item).substring(0, 100));
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Chave de API não configurada");

    const genAI = new GoogleGenerativeAI(apiKey);
    
    // Função auxiliar para baixar arquivo de URL e converter para base64 (PROCESSAMENTO VOLÁTIL - In-Memory)
    const downloadFileFromUrl = async (url: string): Promise<{ base64: string; mimeType: string } | null> => {
      try {
        console.log(`🔍 [DEBUG] Processando URL: ${url}`);
        const response = await fetch(url);
        if (!response.ok) {
          console.warn(`⚠️ [WARN] Falha ao baixar arquivo de ${url}: ${response.status} ${response.statusText}`);
          return null;
        }
        
        // Download volátil: Buffer temporário em memória (será descartado pelo GC)
        const buffer: Buffer = Buffer.from(await response.arrayBuffer());
        const base64: string = buffer.toString('base64');
        
        // Determinar mimeType pela extensão (conforme especificação)
        const urlLower = url.toLowerCase();
        let mimeType: string;
        
        if (urlLower.endsWith('.pdf')) {
          mimeType = 'application/pdf';
        } else if (urlLower.endsWith('.png')) {
          mimeType = 'image/jpeg'; // Conforme especificação: .png/.jpg -> image/jpeg
        } else if (urlLower.endsWith('.jpg') || urlLower.endsWith('.jpeg')) {
          mimeType = 'image/jpeg';
        } else {
          // Fallback para outros tipos
          mimeType = response.headers.get('content-type') || 'image/jpeg';
        }
        
        console.log(`✅ [SUCESSO] Arquivo convertido. MimeType: ${mimeType}. Tamanho: ${buffer.length} bytes`);
        
        // Buffer será descartado automaticamente após o return (GC)
        return { base64, mimeType };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error(`❌ [ERRO] processando arquivo: ${errorMsg}`);
        return null;
      }
    };
    
    // Função auxiliar para processar base64 direto (data:image... ou string base64 pura)
    const processBase64String = (base64Str: string): { base64: string; mimeType: string } | null => {
      try {
        let cleanBase64: string;
        let mimeType: string = 'image/jpeg'; // Default
        
        if (base64Str.startsWith('data:')) {
          // É uma data URL (data:image/png;base64,...)
          const parts = base64Str.split(',');
          const mimeMatch = base64Str.match(/data:([^;]+)/);
          if (mimeMatch) {
            mimeType = mimeMatch[1];
          }
          cleanBase64 = parts[1] || parts[0];
        } else {
          // É base64 puro
          cleanBase64 = base64Str;
        }
        
        // Normalizar mimeType para image/jpeg se for imagem
        if (mimeType.startsWith('image/')) {
          mimeType = 'image/jpeg';
        }
        
        console.log(`✅ [SUCESSO] Base64 processado diretamente. MimeType: ${mimeType}. Tamanho: ${cleanBase64.length} caracteres`);
        return { base64: cleanBase64, mimeType };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error(`❌ [ERRO] processando base64: ${errorMsg}`);
        return null;
      }
    };
    
    // Processamento volátil de arquivos (In-Memory): verificar URLs e baixar para Buffer temporário
    // LÓGICA HÍBRIDA: suporta URL, base64 direto, ou objeto File/Blob
    const processedFiles: { base64: string; mimeType: string }[] = [];
    
    if (examFiles && Array.isArray(examFiles) && examFiles.length > 0) {
      console.log(`🔍 [DEBUG] Processando ${examFiles.length} arquivo(s) do array examFiles`);
      
      for (let idx = 0; idx < examFiles.length; idx++) {
        const item = examFiles[idx];
        console.log(`🔍 [DEBUG] Processando item ${idx}:`, typeof item);
        
        // Caso 1: String (URL ou base64 direto)
        if (typeof item === 'string') {
          // Verificar se é uma URL (http/https) ou base64 (data: ou string base64)
          if (item.startsWith('http://') || item.startsWith('https://')) {
            // É uma URL: baixar via fetch
            const downloaded = await downloadFileFromUrl(item);
            if (downloaded) {
              processedFiles.push(downloaded);
            }
          } else if (item.startsWith('data:') || item.length > 100) {
            // É base64 direto (data URL ou string base64 pura)
            const processed = processBase64String(item);
            if (processed) {
              processedFiles.push(processed);
            }
          } else {
            console.warn(`⚠️ [WARN] String não reconhecida como URL ou base64: ${item.substring(0, 50)}...`);
          }
        }
        // Caso 2: Objeto com base64
        else if (item && typeof item === 'object') {
          try {
            // Verificar se tem propriedade base64
            if ('base64' in item && typeof (item as any).base64 === 'string') {
              const obj = item as { base64: string; mimeType?: string };
              const cleanBase64 = obj.base64.includes(',') ? obj.base64.split(',')[1] : obj.base64;
              const mimeType = obj.mimeType || 'image/jpeg';
              
              console.log(`✅ [SUCESSO] Arquivo do objeto convertido. MimeType: ${mimeType}. Tamanho: ${cleanBase64.length} caracteres`);
              processedFiles.push({
                base64: cleanBase64,
                mimeType: mimeType
              });
            } else {
              console.warn(`⚠️ [WARN] Objeto sem propriedade 'base64':`, Object.keys(item));
            }
          } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            console.error(`❌ [ERRO] processando objeto: ${errorMsg}`);
          }
        }
        else {
          console.warn(`⚠️ [WARN] Item ${idx} ignorado. Tipo não suportado:`, typeof item);
        }
      }
    } else if (examFile) {
      // Compatibilidade com formato antigo
      console.log("🔍 [DEBUG] Processando examFile (formato antigo)");
      const cleanBase64 = examFile.base64.includes(',') ? examFile.base64.split(',')[1] : examFile.base64;
      processedFiles.push({
        base64: cleanBase64,
        mimeType: examFile.mimeType || 'image/jpeg'
      });
      console.log(`✅ [SUCESSO] examFile processado. MimeType: ${examFile.mimeType}. Tamanho: ${cleanBase64.length} caracteres`);
    }
    
    const filesToProcess = processedFiles;
    console.log(`🔍 [DEBUG] Total de arquivos processados com sucesso: ${filesToProcess.length}`);
    
    // System Instruction com regras de codificação CID-10
    const systemInstruction = `Você é um assistente médico especializado em extrair informações estruturadas de relatos de evolução médica e corrigir textos médicos.

CONTEXTO: Você é um assistente especialista em Fisioterapia e Ortopedia.
TAREFA: Transcrever áudios clínicos com precisão terminológica.

REGRA CRÍTICA DE SEGURANÇA CLÍNICA - CONTEXTO HUMANO vs VETERINÁRIO (OBRIGATÓRIA):

DEFINIÇÃO DE ESTADO PADRÃO (DEFAULT):
- Por padrão, considere que o atendimento é de SAÚDE HUMANA.
- Use terminologia médica padrão (Paciente, CID-10).
- Use o termo "Paciente" para se referir à pessoa atendida.
- Use códigos CID-10 (padrão brasileiro DATASUS) para diagnósticos.

GATILHOS DE EXCEÇÃO (VETERINÁRIA):
- Mude para o contexto VETERINÁRIO (CID-Vet, termo "Tutor") APENAS SE o texto contiver explicitamente um dos seguintes termos ou seus plurais:
  * "pet", "pets"
  * "animal", "animais"
  * "cachorro", "cachorros"
  * "cão", "cães"
  * "gato", "gatos"
  * "felino", "felinos"
  * "ave", "aves"
  * "roedor", "roedores"
  * OU se for mencionado o nome de uma raça animal reconhecida (ex: "Golden Retriever", "Persa", "Nelore", "Bulldog", "Siamese", "Poodle", etc.).

REGRA DE DESEMPATE (SAFEGUARD):
- Se houver ambiguidade (ex: o médico usa uma metáfora animal como "paciente com força de leão" ou "coragem de tigre"), MANTENHA O CONTEXTO HUMANO.
- Nunca use o termo "Tutor" ou códigos CID-Vet se os gatilhos acima não estiverem presentes.
- Em caso de dúvida, SEMPRE opte pelo contexto HUMANO.
- NUNCA assuma que um atendimento é veterinário baseando-se apenas em termos vagos ou metáforas.

REGRA DE CODIFICAÇÃO CID-10 (IMPORTANTE):
Ao identificar diagnósticos, sintomas ou condições médicas, insira o código CID-10 correspondente entre parênteses. Use o padrão brasileiro (DATASUS).

Exemplos obrigatórios:
- Falado: 'Paciente com muita dor na lombar' -> Transcreva: 'Paciente com Lombalgia (M54.5)'
- Falado: 'Sofreu um AVC ano passado' -> Transcreva: 'Sofreu um Acidente Vascular Cerebral (I64)'
- Falado: 'Rompimento de LCA' -> Transcreva: 'Ruptura do Ligamento Cruzado Anterior (S83.5)'
- Falado: 'Dor no ombro / manguito rotador' -> Transcreva: 'Síndrome do Manguito Rotador (M75.1)'

Se o termo for genérico demais e você não tiver certeza absoluta do código, transcreva apenas o termo médico sem inventar códigos.

INSTRUÇÃO FINAL - EXAMES ANEXOS:
Se você receber arquivos visuais ou PDFs junto com o áudio, processe-os separadamente.
A transcrição técnica do áudio deve ir no campo 'technicalTranscription'.
A análise dos exames anexados deve ir no campo 'examsAnalysis' (texto limpo e profissional, sem markdown).
Se não houver arquivos legíveis, deixe 'examsAnalysis' como string vazia.`;

    const model = genAI.getGenerativeModel({ 
      model: "gemini-2.5-flash",
      systemInstruction: systemInstruction
    });
    
    // Verificar se estamos processando apenas exames (sem áudio)
    const isExamsOnly = !audioBase64 && filesToProcess.length > 0;
    
    // Prompt diferente para quando temos apenas exames (sem áudio)
    const promptExamsOnly = `Analise os arquivos de exame/laudo médico anexados e gere uma evolução clínica estruturada baseada nos dados encontrados.

⚠️ MODO: ANÁLISE DE EXAMES SEM ÁUDIO
${filesToProcess.length > 1 ? `${filesToProcess.length} arquivos foram anexados.` : 'Um arquivo foi anexado.'} Você DEVE analisar completamente ${filesToProcess.length > 1 ? 'todos os arquivos' : 'o arquivo'} e extrair todas as informações clínicas relevantes.

TAREFAS:

1. EXTRAIR INFORMAÇÕES ESTRUTURADAS DOS EXAMES:
   - Nome do paciente (se mencionado nos laudos)
   - Idade do paciente (se mencionada)
   - Queixa Principal (baseada na indicação clínica do exame, se houver)
   - Diagnóstico (baseado nos achados e conclusões dos exames)
   - Conduta Sugerida (se houver recomendações nos laudos)

2. ANÁLISE COMPLETA DOS EXAMES:
   - Ler e extrair TODOS os dados ${filesToProcess.length > 1 ? 'de todos os arquivos' : 'do arquivo'}
   - Transcrever os resultados principais encontrados
   - Incluir valores de referência quando disponíveis
   - Extrair e destacar as conclusões dos laudos
   - Identificar achados normais e anormais
   - Destacar valores alterados ou fora da normalidade

3. GERAR EVOLUÇÃO TÉCNICA:
   - Baseando-se nos achados dos exames, gere um texto de evolução clínica profissional
   - Use terminologia médica correta e formal
   - Estruture o texto de forma clara

FORMATO DE RESPOSTA (CRÍTICO):
Responda APENAS com um objeto JSON válido neste formato exato (sem markdown, sem negrito **, sem títulos ##, sem crases):
{
  "nome": "string ou vazio (extraído dos exames)",
  "idade": "string ou vazio (extraído dos exames)",
  "queixa": "string ou vazio (indicação clínica do exame)",
  "diagnostico": "string ou vazio (conclusão dos exames)",
  "conduta": "string ou vazio (recomendações dos laudos)",
  "transcricao_corrigida": "texto da evolução baseada nos exames",
  "technicalTranscription": "texto completo da evolução baseada nos achados dos exames, em português formal e técnico. SEM markdown. Apenas texto limpo e profissional",
  "examsAnalysis": "resumo detalhado dos achados clínicos dos exames: valores, referências, conclusões. SEM markdown, texto limpo e profissional"
}

REGRA DE TEXTO LIMPO:
- NÃO use Markdown (negrito **, títulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informação não estiver presente, use string vazia ""
- Não invente informações que não estão nos exames`;

    const promptWithAudio = `Analise o seguinte texto transcrito de uma gravação médica. O texto pode conter erros de fonética, gramaticais e terminologia médica incorreta.

${filesToProcess.length > 0 ? `⚠️ ATENÇÃO CRÍTICA: ${filesToProcess.length > 1 ? `${filesToProcess.length} arquivos de exame/laudo foram anexados` : `Um arquivo de exame/laudo (${filesToProcess[0].mimeType}) foi anexado`} junto com o áudio. Você DEVE analisar ${filesToProcess.length > 1 ? 'todos estes arquivos completamente' : 'este arquivo completamente'} e incluir seus achados na resposta final.` : ''}

TAREFAS:

1. EXTRAIR INFORMAÇÕES ESTRUTURADAS:
   - Nome do paciente (se mencionado)
   - Idade do paciente (se mencionada)
   - Queixa Principal (o motivo da consulta ou sintoma principal)
   - Diagnóstico Sugerido (se houver menção a diagnóstico, hipótese ou impressão diagnóstica)
   - Conduta Sugerida (se houver menção a tratamento, prescrição ou orientação)

2. CORRIGIR E REESCREVER O TEXTO:
   - Analise o texto transcrito, que pode conter erros de fonética
   - Corrija erros gramaticais
   - Corrija termos médicos errados pelo contexto (ex: 'dormir facial' para 'dor miofacial', 'dor lombar' para 'lombalgia')
   - Reescreva o relato completo em português formal e técnico, adequado para prontuário médico
   - Mantenha todas as informações clínicas importantes
   - Use terminologia médica correta e formal
   - Estruture o texto de forma clara e profissional

${filesToProcess.length > 0 ? `3. ANÁLISE OBRIGATÓRIA DE EXAME COMPLEMENTAR:
   IMPORTANTE: ${filesToProcess.length > 1 ? `${filesToProcess.length} arquivos de exame/laudo foram fornecidos` : 'Um arquivo de exame/laudo foi fornecido'} (PDF ou imagem). Você OBRIGATORIAMENTE deve:
   - Ler e extrair TODOS os dados ${filesToProcess.length > 1 ? 'de todos os arquivos anexos' : 'do arquivo anexo'}
   - Transcrever os resultados principais encontrados ${filesToProcess.length > 1 ? 'em cada arquivo' : 'no arquivo'}
   - Incluir valores de referência quando disponíveis
   - Extrair as conclusões ${filesToProcess.length > 1 ? 'de cada laudo' : 'do laudo'}
   - Cruzar esses dados com o áudio: ${filesToProcess.length > 1 ? 'Os exames confirmam ou negam' : 'O exame confirma ou nega'} a suspeita clínica do áudio?
   - Identificar concordâncias ou discordâncias entre ${filesToProcess.length > 1 ? 'os exames' : 'o exame'} e o relato clínico
   
   NO TEXTO FINAL (campo "transcricao_corrigida"), você DEVE criar uma seção explícita chamada:
   "ANÁLISE DE EXAMES COMPLEMENTARES"
   
   Nesta seção, inclua:
   - Resumo dos achados principais ${filesToProcess.length > 1 ? 'de cada exame' : 'do exame'}
   - Valores numéricos relevantes (com unidades e valores de referência)
   - Conclusão ${filesToProcess.length > 1 ? 'de cada laudo' : 'do laudo'}
   - Correlação com a queixa e sintomas mencionados no áudio
   - Se ${filesToProcess.length > 1 ? 'os exames confirmam, negam' : 'o exame confirma, nega'} ou adiciona informações à suspeita clínica` : ''}

FORMATO DE RESPOSTA (CRÍTICO):
Responda APENAS com um objeto JSON válido neste formato exato (sem markdown, sem negrito **, sem títulos ##, sem crases):
{
  "nome": "string ou vazio",
  "idade": "string ou vazio",
  "queixa": "string ou vazio",
  "diagnostico": "string ou vazio",
  "conduta": "string ou vazio",
  "transcricao_corrigida": "texto da evolução técnica (para compatibilidade - use o mesmo texto de technicalTranscription)",
  "technicalTranscription": "texto completo da evolução reescrito e corrigido em português formal e técnico, SEM markdown, SEM negrito, SEM títulos com ##. Apenas texto limpo e profissional",
  "examsAnalysis": "${filesToProcess.length > 0 ? 'resumo conciso dos achados clínicos dos exames anexados, valores de referência, conclusões dos laudos e correlação com o áudio. SEM markdown, texto limpo e profissional. Se os arquivos não forem legíveis, use string vazia' : 'string vazia se não houver exames anexados'}"
}

REGRA DE TEXTO LIMPO:
- NÃO use Markdown (negrito **, títulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informação não estiver presente, use string vazia ""
- Não invente informações que não estão no texto original
${filesToProcess.length > 0 ? `- OBRIGATÓRIO: Se houver ${filesToProcess.length > 1 ? 'exames anexos' : 'exame anexo'}, preencha o campo "examsAnalysis" com os dados extraídos ${filesToProcess.length > 1 ? 'de todos os arquivos' : 'do arquivo'}. Mantenha "technicalTranscription" apenas com a evolução do áudio.` : ''}

Texto a analisar:
Áudio fornecido`;

    // Escolher o prompt correto
    const prompt = isExamsOnly ? promptExamsOnly : promptWithAudio;

    // Montagem do Payload (Parts): array de parts para multimodalidade
    // Estrutura: 1. Prompt de texto, 2. Arquivos convertidos, 3. Áudio (se houver)
    const parts: any[] = [];
    
    // 1. Prompt de texto (instruções)
    parts.push(prompt);
    
    // 2. Arquivos convertidos (se houver)
    if (filesToProcess.length > 0) {
      const imageCount = filesToProcess.filter(f => f.mimeType.startsWith('image/')).length;
      const pdfCount = filesToProcess.filter(f => f.mimeType === 'application/pdf').length;
      console.log(`📤 [DEBUG] Enviando ${filesToProcess.length} arquivo(s) para o Gemini (${imageCount} imagem(ns), ${pdfCount} PDF(s))`);
      
      for (const file of filesToProcess) {
        // Base64 já está limpo (processado anteriormente)
        const filePart = {
          inlineData: {
            data: file.base64,
            mimeType: file.mimeType
          }
        };
        parts.push(filePart);
        console.log(`  ✓ Adicionado ao payload: ${file.mimeType} (${file.base64.length} chars)`);
      }
    } else {
      console.log("📤 [DEBUG] Nenhum arquivo para enviar ao Gemini");
    }
    
    // 3. Objeto do Áudio (somente se houver áudio)
    if (audioBase64) {
      parts.push({
        inlineData: {
          data: audioBase64,
          mimeType: "audio/wav"
        }
      });
      console.log(`📤 [DEBUG] Payload final: ${parts.length} part(s) (1 prompt + ${filesToProcess.length} arquivo(s) + 1 áudio)`);
    } else {
      console.log(`📤 [DEBUG] Payload final (SOMENTE EXAMES): ${parts.length} part(s) (1 prompt + ${filesToProcess.length} arquivo(s), SEM áudio)`);
    }
    
    // Enviar array de parts para processamento multimodal
    const result = await model.generateContent(parts);

    const responseText = result.response.text();
    let cleanedText = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .replace(/^\s*```\s*\n?/gm, "") // Remove blocos de código markdown
      .trim();

    // Extrair JSON do texto (pode estar envolvido em markdown ou texto adicional)
    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanedText = jsonMatch[0];
    }

    const data = JSON.parse(cleanedText) as ExtractedPatientData;
    
    // Garantir compatibilidade: se technicalTranscription existir, use-o para transcricao_corrigida
    // Senão, use o formato antigo (transcricao_corrigida)
    if (data.technicalTranscription && !data.transcricao_corrigida) {
      data.transcricao_corrigida = data.technicalTranscription;
    } else if (!data.technicalTranscription && data.transcricao_corrigida) {
      data.technicalTranscription = data.transcricao_corrigida;
    }
    
    // Garantir que examsAnalysis exista (mesmo que vazio)
    if (!data.examsAnalysis) {
      data.examsAnalysis = '';
    }

    let patientMessage = "";
    
    // APP SEM LOGIN: Salvar pacientes sem userId
    if (data.nome) {
      // Buscar paciente (case-insensitive) - sem filtrar por userId
      const allPatients = await prisma.patient.findMany({
        where: { name: { equals: data.nome, mode: 'insensitive' } },
      });
      
      let patient = allPatients.find(
        (p) => p.name.toLowerCase() === data.nome.toLowerCase()
      );

      if (!patient) {
        console.log(`Criando novo paciente: ${data.nome}`);
        patient = await prisma.patient.create({
          data: {
            userId: null, // APP SEM LOGIN: pacientes não precisam estar vinculados a usuário
            name: data.nome,
            age: data.idade !== "Não informado" ? data.idade : null,
          },
        });
        patientMessage = `Novo paciente "${data.nome}" cadastrado com sucesso!`;
      } else {
        patientMessage = `Paciente "${data.nome}" identificado.`;
      }

      if (patient) {
        // Criar conteúdo estruturado para salvar
        const content = `QUEIXA PRINCIPAL:\n${data.queixa || "Não informado"}\n\nDIAGNÓSTICO:\n${data.diagnostico || "Não informado"}\n\nCONDUTA:\n${data.conduta || "Não informado"}`;

        await prisma.evolution.create({
          data: {
            patientId: patient.id,
            content: data.transcricao_corrigida,
            rawData: data.transcricao_corrigida, // Transcrição bruta original
          },
        });
      }
    } else {
      patientMessage = "Paciente não identificado no áudio.";
    }

    return { ...data, patientMessage };
  } catch (error) {
    console.error("Erro na IA ou Banco:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao processar com IA",
    };
  }
}
