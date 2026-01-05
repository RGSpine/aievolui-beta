"use server";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

export interface ExtractedPatientData {
  nome: string;
  idade: string;
  queixa: string;
  diagnostico: string;
  conduta: string;
  transcricao_corrigida: string;
}

export async function generateEvolution(
  audioBase64: string
): Promise<ExtractedPatientData & { patientMessage?: string } | { error: string }> {
  try {
    // MVP SEM AUTENTICAÇÃO: Session é opcional
    const session = await auth();
    const userId = session?.user?.id as string | undefined;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Chave de API não configurada");

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const prompt = `Você é um assistente médico especializado em extrair informações estruturadas de relatos de evolução médica e corrigir textos médicos.

Analise o seguinte texto transcrito de uma gravação médica. O texto pode conter erros de fonética, gramaticais e terminologia médica incorreta.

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

Texto a analisar:
${audioBase64 ? "Áudio fornecido" : "Texto de fallback se áudio não for processado"}
`;

    const result = await model.generateContent([
      prompt,
      { inlineData: { data: audioBase64, mimeType: "audio/wav" } },
    ]);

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
    
    // MVP SEM AUTENTICAÇÃO: Só salvar no banco se houver userId
    if (userId) {
      // Buscar paciente do usuário atual (case-insensitive)
      const allPatients = await prisma.patient.findMany({
        where: { userId },
      });
      
      let patient = allPatients.find(
        (p) => p.name.toLowerCase() === data.nome.toLowerCase()
      );

      if (!patient && data.nome) {
        console.log(`Criando novo paciente: ${data.nome}`);
        patient = await prisma.patient.create({
          data: {
            userId,
            name: data.nome,
            age: data.idade !== "Não informado" ? data.idade : null,
          },
        });
        patientMessage = `Novo paciente "${data.nome}" cadastrado com sucesso!`;
      } else if (patient) {
        patientMessage = `Paciente "${data.nome}" identificado.`;
      } else {
        patientMessage = "Paciente não identificado no áudio.";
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
      patientMessage = "Modo visitante: dados não serão salvos no banco.";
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
