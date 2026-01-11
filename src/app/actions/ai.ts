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
}

export async function generateEvolution(
  audioBase64: string,
  examFile?: { base64: string; mimeType: string; fileName: string } | null,
  examFiles?: { base64: string; mimeType: string; fileName: string }[]
): Promise<ExtractedPatientData & { patientMessage?: string } | { error: string }> {
  try {
    // APP SEM LOGIN: Não requer autenticação

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Chave de API não configurada");

    const genAI = new GoogleGenerativeAI(apiKey);
    
    // Priorizar examFiles (array) sobre examFile (único) para compatibilidade
    const filesToProcess = examFiles && examFiles.length > 0 ? examFiles : (examFile ? [examFile] : []);
    
    // System Instruction com regras de codificação CID-10
    const systemInstruction = `Você é um assistente médico especializado em extrair informações estruturadas de relatos de evolução médica e corrigir textos médicos.

CONTEXTO: Você é um assistente especialista em Fisioterapia e Ortopedia.
TAREFA: Transcrever áudios clínicos com precisão terminológica.

REGRA DE CODIFICAÇÃO CID-10 (IMPORTANTE):
Ao identificar diagnósticos, sintomas ou condições médicas, insira o código CID-10 correspondente entre parênteses. Use o padrão brasileiro (DATASUS).

Exemplos obrigatórios:
- Falado: 'Paciente com muita dor na lombar' -> Transcreva: 'Paciente com Lombalgia (M54.5)'
- Falado: 'Sofreu um AVC ano passado' -> Transcreva: 'Sofreu um Acidente Vascular Cerebral (I64)'
- Falado: 'Rompimento de LCA' -> Transcreva: 'Ruptura do Ligamento Cruzado Anterior (S83.5)'
- Falado: 'Dor no ombro / manguito rotador' -> Transcreva: 'Síndrome do Manguito Rotador (M75.1)'

Se o termo for genérico demais e você não tiver certeza absoluta do código, transcreva apenas o termo médico sem inventar códigos.`;

    const model = genAI.getGenerativeModel({ 
      model: "gemini-2.5-flash",
      systemInstruction: systemInstruction
    });
    
    const prompt = `Analise o seguinte texto transcrito de uma gravação médica. O texto pode conter erros de fonética, gramaticais e terminologia médica incorreta.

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

IMPORTANTE:
- Responda APENAS com um JSON válido, sem crases, sem markdown, sem texto adicional
- Use este formato exato:
{
  "nome": "string ou vazio",
  "idade": "string ou vazio",
  "queixa": "string ou vazio",
  "diagnostico": "string ou vazio",
  "conduta": "string ou vazio",
  "transcricao_corrigida": "texto completo reescrito e corrigido em português formal e técnico"
}
- Se alguma informação não estiver presente no texto, use string vazia ""
- O campo "transcricao_corrigida" deve conter o relato completo reescrito, corrigido e formatado profissionalmente
- Não invente informações que não estão no texto original
${filesToProcess.length > 0 ? `- OBRIGATÓRIO: Se houver ${filesToProcess.length > 1 ? 'exames anexos' : 'exame anexo'}, você DEVE incluir a seção "ANÁLISE DE EXAMES COMPLEMENTARES" no campo "transcricao_corrigida" com os dados extraídos ${filesToProcess.length > 1 ? 'de todos os arquivos' : 'do arquivo'}` : ''}

Texto a analisar:
${audioBase64 ? "Áudio fornecido" : "Texto de fallback se áudio não for processado"}
`;

    // Construir o payload para a API do Gemini
    // Ordem: prompt primeiro, depois dados multimodais (exames antes do áudio)
    const contentArray: any[] = [prompt];
    
    // Se houver arquivos de exame, adicionar ao array ANTES do áudio
    if (filesToProcess.length > 0) {
      console.log("🔍 [DEBUG] Enviando arquivo(s) para IA:", filesToProcess.length > 1 ? `${filesToProcess.length} arquivos` : "1 arquivo");
      
      for (const file of filesToProcess) {
        // Garantir que o base64 está limpo (sem prefixo data:...;base64,)
        let cleanBase64 = file.base64;
        if (cleanBase64.includes(',')) {
          cleanBase64 = cleanBase64.split(',')[1];
        }
        
        console.log("🔍 [DEBUG] Arquivo:", file.fileName);
        console.log("🔍 [DEBUG] MimeType:", file.mimeType);
        console.log("🔍 [DEBUG] Tamanho base64:", cleanBase64.length, "caracteres");
        
        const examData = { 
          inlineData: { 
            data: cleanBase64, 
            mimeType: file.mimeType 
          } 
        };
        
        contentArray.push(examData);
      }
    } else {
      console.log("🔍 [DEBUG] Enviando arquivo para IA:", "NÃO");
    }
    
    // Sempre adicionar o áudio por último
    contentArray.push({ inlineData: { data: audioBase64, mimeType: "audio/wav" } });
    
    console.log("🔍 [DEBUG] Total de elementos no contentArray:", contentArray.length);
    console.log("🔍 [DEBUG] Estrutura:", contentArray.map((item, idx) => 
      idx === 0 ? "prompt (texto)" : `item ${idx} (${typeof item === 'object' && 'inlineData' in item ? 'multimodal' : 'unknown'})`
    ));
    
    const result = await model.generateContent(contentArray);

    const responseText = result.response.text();
    let cleanedText = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanedText = jsonMatch[0];
    }

    const data = JSON.parse(cleanedText) as ExtractedPatientData;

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
