"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { Part } from "@google/generative-ai";
import {
  getGeminiModel,
  generateContentSafe,
  generateContentSafeWithModelFallback,
  getAudioMultimodalModelIds,
  getDocumentMergeVisionModelIds,
} from "@/lib/gemini";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import { getAuthenticatedDbUserId } from "@/lib/patient-ownership";
import {
  shouldTryEvolutionTwoPhaseFallback,
  generateEvolutionResponseViaTwoPhase,
} from "@/lib/evolution-llm-fallback";
import {
  approxBytesFromBase64,
  evolutionMultimodalTimeoutMs,
  hasUsableEvolutionTranscription,
  isLongEvolutionAudio,
} from "@/lib/evolution-long-audio";
import { generateTextWithDeepSeek, isDeepSeekConfigured } from "@/lib/deepseek";
import {
  parseAndSanitizeEvolutionArtifacts,
  type PatientHandoutStored,
  type ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";
// extractTagFromMeta removido - tags agora são extraídas apenas em saveEvolution (patient.ts)

export interface ClinicalMeta {
  // Fisioterapia/Ed. Fisica/TO
  anatomia?: string;
  patologia?: string;
  intervencao?: string;
  // Psicologia/Psiquiatria
  humor?: string;
  tema_central?: string;
  abordagem?: string;
  // Nutricao/Medicina
  diagnostico_meta?: string;
  conduta_meta?: string;
  adesao?: string;
  // Odontologia/Fonoaudiologia
  regiao_foco?: string;
  procedimento?: string;
  // Veterinaria
  especie?: string;
  sistema?: string;
  // Campos genericos
  [key: string]: string | undefined;
}

export interface ExtractedPatientData {
  nome: string;
  idade: string;
  dataAtendimento?: string;
  queixa: string;
  diagnostico: string;
  conduta: string;
  transcricao_corrigida: string;
  technicalTranscription?: string; // Transcricao tecnica (evolucao)
  examsAnalysis?: string; // Analise de exames complementares
  clinicalMeta?: ClinicalMeta; // Metadados clinicos extraidos pela IA
  /** Checklist / lembretes para o profissional (distinto do handout do paciente). */
  professionalActions?: ProfessionalActionsStored;
  /** Pontos-chave em linguagem acessível para o paciente. */
  patientHandout?: PatientHandoutStored;
}

/** Extrai o primeiro objeto JSON balanceado (evita regex gananciosa com chaves dentro de strings). */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (escape) {
      escape = false;
      continue;
    }
    if (c === "\\" && inString) {
      escape = true;
      continue;
    }
    if (c === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Remove blocos/linhas de identificação do paciente do corpo da evolução técnica.
 * Esses dados já são expostos nos campos estruturados (nome, idade, etc.).
 */
function sanitizeTechnicalNarrative(
  raw: string | undefined,
  nome?: string,
  idade?: string,
): string {
  if (!raw) return "";
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((line) => {
      const normalized = line
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
      if (!normalized) return true;
      if (/^evolucao clinica/i.test(normalized)) return false;
      if (/^evolucao clinica fisioterapeutica/i.test(normalized)) return false;
      if (/^identificacao do paciente/i.test(normalized)) return false;
      if (/^paciente:\s*/i.test(normalized)) return false;
      if (/^idade:\s*/i.test(normalized)) return false;
      if (/^perfil:\s*/i.test(normalized)) return false;
      return true;
    });
  let out = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

  // Remove frase inicial de identificação (ex.: "Paciente X, 42 anos, ...")
  if (nome?.trim()) {
    const nomeEsc = escapeRegExp(nome.trim());
    out = out.replace(new RegExp(`^paciente\\s+${nomeEsc}\\s*,?\\s*`, "i"), "");
    out = out.replace(new RegExp(`^${nomeEsc}\\s*,?\\s*`, "i"), "");
  }
  // Remove padrões comuns no início: "Paciente, 42 anos, ..." / "Paciente de 42 anos, ..."
  out = out.replace(/^paciente\s*,\s*\d{1,3}\s*anos\s*,?\s*/i, "");
  out = out.replace(/^paciente\s+de\s+\d{1,3}\s*anos\s*,?\s*/i, "");
  if (idade?.trim()) {
    const idadeEsc = escapeRegExp(idade.trim());
    out = out.replace(new RegExp(`^${idadeEsc}\\s*,?\\s*`, "i"), "");
    out = out.replace(new RegExp(`^paciente\\s*,?\\s*${idadeEsc}\\s*,?\\s*`, "i"), "");
    out = out.replace(new RegExp(`^paciente\\s+de\\s+${idadeEsc}\\s*,?\\s*`, "i"), "");
  } else {
    out = out.replace(/^\d{1,3}\s*anos\s*,?\s*/i, "");
  }

  return out.trim();
}

// Métricas clínicas estruturadas para a "Evolução Visual"
export interface VisualMetric {
  name: string; // Ex.: "Dor (EVA)", "Total SF-36", "Carga (kg)"
  value: number; // escala definida pelo nome/contexto (não limitada a 0–10)
  date: string; // ISO date (YYYY-MM-DD)
  sourceEvolutionId?: string;
}

// Funcao para gerar instrucoes de extracao de metadados baseadas na profissao
function getClinicalTaggingInstruction(profession: string | null): string {
  const professionLower = (profession || '').toLowerCase();
  
  // Regras gerais para todas as profissoes - REFATORADO para termos guarda-chuva
  const regrasGerais = `
REGRAS CRITICAS PARA CLINICAL TAGGER:
1. EXTRAIA APENAS O DIAGNOSTICO PRINCIPAL - NAO extraia tratamentos/condutas/procedimentos
2. O campo "diagnostico" e OBRIGATORIO - preencha com o QUADRO CLINICO, nunca com regiao anatomica
3. Use o NOME DA CONDICAO CLINICA, nao o local anatomico (ex: "Tendinopatia" e nao "Ombro")
4. Simplifique para o TERMO GUARDA-CHUVA mais abrangente:
   - "Tendinopatia reativa do supraespinhal direito" -> "Tendinopatia"
   - "Lombalgia mecanica cronica" -> "Lombalgia"
   - "Gonartrose bilateral grau III" -> "Artrose"
   - "Transtorno depressivo maior" -> "Depressao"
   - "Fascite plantar cronica" -> "Fasciopatia Plantar"
5. Remova codigos CID-10 (ex: "Lombalgia" e nao "Lombalgia M54.5")
6. Use 1-2 palavras (maximo 20 caracteres)
7. NAO COLOQUE no diagnostico: nomes de musculos, regioes anatomicas puras, tratamentos
8. Se nao houver diagnostico claro, deixe o campo VAZIO

EXEMPLOS DE TERMOS GUARDA-CHUVA CORRETOS:
- Tendinopatia (engloba: tendinite, tendinose, tendinopatia reativa, epicondilite)
- Lombalgia (engloba: dor lombar, lombalgia mecanica, lombociatalgia)
- Artropatia (engloba: artrose, artrite, condromalacia, osteoartrite)
- Discopatia (engloba: hernia discal, protrusao, abaulamento discal)
- Bursite (engloba: bursite subacromial, trocanterica, etc.)
- Lesao Ligamentar (engloba: entorse, ruptura LCA, instabilidade)
- Neuropatia (engloba: tunel carpo, radiculopatia, neuralgia)
- Depressao, Ansiedade, TDAH, Burnout (para psicologia)
- Obesidade, Diabetes, Hipertensao (para nutricao/medicina)
- Doenca Periodontal, DTM, Carie (para odontologia)
- Disfonia, Disfagia (para fonoaudiologia)
- Dermatopatia, Otite, Cardiopatia (para veterinaria)`;
  
  // Fisioterapia, Educacao Fisica, Terapia Ocupacional
  if (professionLower.includes('fisioterapeuta') || 
      professionLower.includes('fisioterapia') ||
      professionLower.includes('educador') || 
      professionLower.includes('educacao fisica') ||
      professionLower.includes('terapeuta ocupacional') ||
      professionLower.includes('terapia ocupacional')) {
    return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - O QUADRO CLINICO simplificado (ex: Tendinopatia, Lombalgia, Artropatia, Bursite, Lesao Ligamentar, Fasciopatia Plantar, Sindrome Miofascial, Neuropatia, Fratura, Lesao Muscular, Fibromialgia, Capsulite Adesiva, Lesao Manguito Rotador, Sindrome Patelofemoral, Pos-Operatorio)",
  "regiao": "regiao anatomica APENAS se complementar (ex: Ombro, Joelho, Tornozelo)"
}

REGRA CRITICA: O campo "diagnostico" SEMPRE deve conter a CONDICAO CLINICA.
- CORRETO: "diagnostico": "Tendinopatia", "regiao": "Ombro"
- ERRADO: "diagnostico": "", "regiao": "Coluna Lombar" (regiao sem diagnostico)
- ERRADO: "diagnostico": "Coluna Lombar" (isso e regiao, nao diagnostico)

Se o texto menciona "dor no ombro" sem diagnostico especifico, use "diagnostico": "Sindrome Dolorosa"`;
  }
  
  // Psicologia, Psiquiatria
  if (professionLower.includes('psicologo') || 
      professionLower.includes('psicologia') ||
      professionLower.includes('psiquiatra') || 
      professionLower.includes('psiquiatria')) {
    return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - O QUADRO simplificado (ex: Depressao, Ansiedade, TDAH, Burnout, Luto, Transtorno do Panico, TOC, TEPT, Transtorno Alimentar, TEA, Dependencia Quimica)"
}

REGRA: Use o termo guarda-chuva. "Transtorno depressivo maior" -> "Depressao"`;
  }
  
  // Nutricao, Medicina Geral
  if (professionLower.includes('nutricionista') || 
      professionLower.includes('nutricao') ||
      professionLower.includes('medico') || 
      professionLower.includes('medicina') ||
      professionLower.includes('clinico geral')) {
    return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - Condicao principal simplificada (ex: Obesidade, Diabetes, Hipertensao, Dislipidemia, Doenca Renal, Tireopatia, Anemia, Doenca Hepatica)"
}`;
  }
  
  // Odontologia, Fonoaudiologia
  if (professionLower.includes('dentista') || 
      professionLower.includes('odontologia') ||
      professionLower.includes('fonoaudiologo') || 
      professionLower.includes('fonoaudiologia')) {
    return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - Condicao simplificada (ex: Carie, Doenca Periodontal, DTM, Maloclusao, Endodontia, Disfonia, Disfagia, Disturbio de Linguagem, Disturbio de Fala, Disturbio Auditivo)"
}`;
  }
  
  // Veterinaria
  if (professionLower.includes('veterinario') || 
      professionLower.includes('veterinaria')) {
    return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - Condicao simplificada (ex: Dermatopatia, Otite, Gastroenteropatia, Doenca Renal Cronica, Cardiopatia, Endocrinopatia, Displasia, Fratura)",
  "especie": "especie do animal (ex: Canino, Felino, Equino)"
}`;
  }
  
  // Profissao nao mapeada - usar formato generico
  return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "diagnostico": "OBRIGATORIO - condicao clinica identificada em 1-2 palavras (o QUADRO, nao a regiao)"
}`;
}

// Funcao para revisar e organizar texto de evolucao com IA
export async function reviseEvolutionContent(
  content: string
): Promise<ExtractedPatientData | { error: string }> {
  try {
    // Buscar profissao do usuario logado
    let userProfession: string | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser?.email) {
        const userFromDb = await prisma.user.findUnique({
          where: { email: authUser.email },
          select: { profession: true },
        });
        userProfession = userFromDb?.profession || null;
      }
    } catch (e) {
      console.warn("[Revision] Nao foi possivel buscar dados do usuario:", e);
    }

    const clinicalTaggingInstruction = getClinicalTaggingInstruction(userProfession);

    const systemInstruction = `Voce e um assistente medico especializado em organizar e estruturar evolucoes clinicas.
Sua tarefa e revisar o texto de evolucao fornecido e:
1. Organizar as informacoes de forma logica e profissional
2. Corrigir erros gramaticais e de terminologia medica
3. Adicionar codigos CID-10 quando aplicavel
4. Manter TODAS as informacoes originais (nao remover nada)
5. Estruturar em secoes claras (Queixa, Diagnostico, Conduta, etc.)
6. Usar linguagem tecnica apropriada para prontuario
${userProfession ? `Contexto: Profissional da area de ${userProfession}` : ''}

${clinicalTaggingInstruction}`;

    const model = getGeminiModel({ systemInstruction });

    const prompt = `Revise e organize o seguinte texto de evolucao clinica:

TEXTO ORIGINAL:
${content}

TAREFAS:
1. Extraia informacoes estruturadas (nome, idade, queixa, diagnostico, conduta)
2. Reescreva o texto de forma organizada e profissional
3. Adicione codigos CID-10 quando aplicavel
4. Mantenha TODAS as informacoes originais
5. Extraia metadados clinicos para o Clinical Tagger

FORMATO DE RESPOSTA (CRITICO):
Responda APENAS com um objeto JSON valido:
{
  "nome": "string ou vazio",
  "idade": "string ou vazio",
  "queixa": "string ou vazio",
  "diagnostico": "string ou vazio",
  "conduta": "string ou vazio",
  "transcricao_corrigida": "texto revisado e organizado",
  "technicalTranscription": "texto revisado completo, profissional, sem markdown",
  "examsAnalysis": "analise de exames se mencionados, ou vazio",
  "clinicalMeta": { ... metadados clinicos ... }
}`;

    let responseText: string;
    try {
      const result = await generateContentSafe(model, prompt, 90_000, 1);
      responseText = result.response.text();
    } catch (geminiErr) {
      if (isDeepSeekConfigured()) {
        console.warn(
          "[Revision] Gemini falhou; tentando DeepSeek:",
          geminiErr instanceof Error ? geminiErr.message : geminiErr,
        );
        responseText = await generateTextWithDeepSeek({
          systemInstruction,
          userPrompt: prompt,
          timeoutMs: 90_000,
        });
      } else {
        throw geminiErr;
      }
    }

    let cleanedText = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanedText = jsonMatch[0];
    }

    const data = JSON.parse(cleanedText) as ExtractedPatientData;
    
    // Garantir compatibilidade
    if (data.technicalTranscription && !data.transcricao_corrigida) {
      data.transcricao_corrigida = data.technicalTranscription;
    } else if (!data.technicalTranscription && data.transcricao_corrigida) {
      data.technicalTranscription = data.transcricao_corrigida;
    }

    const cleanedTechnical = sanitizeTechnicalNarrative(
      data.technicalTranscription,
      data.nome,
      data.idade,
    );
    if (cleanedTechnical) {
      data.technicalTranscription = cleanedTechnical;
      data.transcricao_corrigida = cleanedTechnical;
    }
    
    if (!data.examsAnalysis) {
      data.examsAnalysis = '';
    }

    return data;
  } catch (error) {
    console.error("Erro na revisao com IA:", error);
    return {
      error: formatAiProviderErrorForUser(error),
    };
  }
}

export async function generateEvolution(
  audioBase64: string | null, // Agora pode ser null para processar apenas exames
  examFile?: { base64: string; mimeType: string; fileName: string } | null,
  examFiles?: { base64: string; mimeType: string; fileName: string }[] | string[],
  existingContent?: string, // Conteudo existente para merge inteligente
  audioMimeType?: string | null,
  audioDurationSec?: number | null,
): Promise<ExtractedPatientData & { patientMessage?: string } | { error: string }> {
  try {
    const currentDateBr = new Date().toLocaleDateString("pt-BR");
    // Buscar profissao e ID do usuario logado
    let userProfession: string | null = null;
    let loggedUserId: string | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser?.email) {
        const userFromDb = await prisma.user.findUnique({
          where: { email: authUser.email },
          select: { id: true, profession: true },
        });
        loggedUserId = userFromDb?.id || null;
        userProfession = userFromDb?.profession || null;
        console.log(`[Clinical Tagger] Usuario: ${loggedUserId}, Profissao: ${userProfession || 'Nao definida'}`);
      }
    } catch (e) {
      console.warn("[Clinical Tagger] Nao foi possivel buscar dados do usuario:", e);
    }

    // NUNCA fazer JSON.stringify em objetos com base64 — duplica MB na RAM e pode derrubar o serverless (413/OOM/timeout).
    if (!examFiles || !Array.isArray(examFiles)) {
      console.log("[generateEvolution] examFiles: ausente ou não é array");
    } else {
      console.log(`[generateEvolution] examFiles: ${examFiles.length} item(ns)`);
      examFiles.forEach((item, idx) => {
        if (item && typeof item === "object" && item !== null && "base64" in item) {
          const o = item as { base64?: string; mimeType?: string; fileName?: string };
          console.log(
            `[generateEvolution]   [${idx}] file=${o.fileName ?? "?"} mime=${o.mimeType ?? "?"} base64Chars=${o.base64?.length ?? 0}`,
          );
        } else if (typeof item === "string") {
          console.log(`[generateEvolution]   [${idx}] string length=${item.length}`);
        } else {
          console.log(`[generateEvolution]   [${idx}] tipo=${typeof item}`);
        }
      });
    }

    // Validação de URL contra SSRF (Server-Side Request Forgery)
    const isUrlSafe = (urlStr: string): boolean => {
      try {
        const parsed = new URL(urlStr);
        if (!['http:', 'https:'].includes(parsed.protocol)) return false;
        const hostname = parsed.hostname.toLowerCase();
        if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '0.0.0.0') return false;
        if (hostname.startsWith('10.') || hostname.startsWith('192.168.')) return false;
        if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return false;
        if (hostname === '169.254.169.254' || hostname === 'metadata.google.internal') return false;
        if (hostname.startsWith('169.254.')) return false;
        return true;
      } catch {
        return false;
      }
    };

    // Função auxiliar para baixar arquivo de URL e converter para base64 (PROCESSAMENTO VOLÁTIL - In-Memory)
    const downloadFileFromUrl = async (url: string): Promise<{ base64: string; mimeType: string } | null> => {
      try {
        if (!isUrlSafe(url)) {
          console.warn(`⚠️ [SECURITY] URL bloqueada por proteção SSRF: ${url}`);
          return null;
        }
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
            if (
              "base64" in item &&
              typeof item === "object" &&
              item !== null &&
              typeof (item as { base64?: unknown }).base64 === "string"
            ) {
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
    
    // Obter instrucoes de Clinical Tagger baseadas na profissao
    const clinicalTaggingInstruction = getClinicalTaggingInstruction(userProfession);
    
    // System Instruction com regras de codificacao CID-10 e Clinical Tagger
    const systemInstruction = `Voce e um assistente medico especializado em extrair informacoes estruturadas de relatos de evolucao medica e corrigir textos medicos.

CONTEXTO: Voce e um assistente especialista em saude${userProfession ? `, com foco em ${userProfession}` : ''}.
TAREFA: Transcrever audios clinicos com precisao terminologica e extrair metadados estruturados.

REGRA CRITICA DE SEGURANCA CLINICA - CONTEXTO HUMANO vs VETERINARIO (OBRIGATORIA):

DEFINICAO DE ESTADO PADRAO (DEFAULT):
- Por padrao, considere que o atendimento e de SAUDE HUMANA.
- Use terminologia medica padrao (Paciente, CID-10).
- Use o termo "Paciente" para se referir a pessoa atendida.
- Use codigos CID-10 (padrao brasileiro DATASUS) para diagnosticos.

GATILHOS DE EXCECAO (VETERINARIA):
- Mude para o contexto VETERINARIO (CID-Vet, termo "Tutor") APENAS SE o texto contiver explicitamente um dos seguintes termos ou seus plurais:
  * "pet", "pets"
  * "animal", "animais"
  * "cachorro", "cachorros"
  * "cao", "caes"
  * "gato", "gatos"
  * "felino", "felinos"
  * "ave", "aves"
  * "roedor", "roedores"
  * OU se for mencionado o nome de uma raca animal reconhecida (ex: "Golden Retriever", "Persa", "Nelore", "Bulldog", "Siamese", "Poodle", etc.).

REGRA DE DESEMPATE (SAFEGUARD):
- Se houver ambiguidade (ex: o medico usa uma metafora animal como "paciente com forca de leao" ou "coragem de tigre"), MANTENHA O CONTEXTO HUMANO.
- Nunca use o termo "Tutor" ou codigos CID-Vet se os gatilhos acima nao estiverem presentes.
- Em caso de duvida, SEMPRE opte pelo contexto HUMANO.
- NUNCA assuma que um atendimento e veterinario baseando-se apenas em termos vagos ou metaforas.

REGRA DE CODIFICACAO CID-10 (IMPORTANTE):
Ao identificar diagnosticos, sintomas ou condicoes medicas, insira o codigo CID-10 correspondente entre parenteses. Use o padrao brasileiro (DATASUS).

Exemplos obrigatorios:
- Falado: 'Paciente com muita dor na lombar' -> Transcreva: 'Paciente com Lombalgia (M54.5)'
- Falado: 'Sofreu um AVC ano passado' -> Transcreva: 'Sofreu um Acidente Vascular Cerebral (I64)'
- Falado: 'Rompimento de LCA' -> Transcreva: 'Ruptura do Ligamento Cruzado Anterior (S83.5)'
- Falado: 'Dor no ombro / manguito rotador' -> Transcreva: 'Sindrome do Manguito Rotador (M75.1)'

Se o termo for generico demais e voce nao tiver certeza absoluta do codigo, transcreva apenas o termo medico sem inventar codigos.

REGRA DE DATA DO ATENDIMENTO (OBRIGATORIA):
- Extraia a data do atendimento quando houver mencao explicita no audio/relato/anexos (ex.: "23/04/2026", "23-04-2026", "23 de abril de 2026", "ontem", "anteontem", "hoje").
- Devolva essa data no campo "dataAtendimento" no formato DD/MM/AAAA.
- Se nao houver mencao de data, use a data atual (${currentDateBr}) em "dataAtendimento".
- Nao invente datas futuras.

INSTRUCAO FINAL - EXAMES ANEXOS:
Se voce receber arquivos visuais ou PDFs junto com o audio, processe-os separadamente.
A transcricao tecnica do audio deve ir no campo 'technicalTranscription'.
A analise dos exames anexados deve ir no campo 'examsAnalysis' (texto limpo e profissional, sem markdown).
Se nao houver arquivos legiveis, deixe 'examsAnalysis' como string vazia.

${clinicalTaggingInstruction}`;

    // Verificar se estamos processando apenas exames (sem áudio)
    const isExamsOnly = !audioBase64 && filesToProcess.length > 0;
    
    // Verificar se estamos no modo merge (adicionando a conteudo existente)
    const isMergeMode = !!existingContent;

    const documentMergeFilesHint =
      isMergeMode && filesToProcess.length > 0
        ? `
ANEXOS NO CONTEXTO DE DOCUMENTO CLINICO (RECIBO, PEDIDOS, ATESTADOS, ETC.):
Os ficheiros podem ser capturas de ecra de pagamento (Pix, MB Way, apps bancarias), comprovativos ou recibos. Extraia valor, moeda, data, referencia ou ID da transacao e interlocutores quando legiveis e incorpore no CONTEUDO EXISTENTE como factos em portugues formal, sem apagar informacao correta ja presente.
Se forem exames ou laudos, resuma achados uteis para o documento em elaboracao.
`
        : "";

    // Instrucao de merge para adicionar ao prompt
    const mergeInstruction = existingContent ? `
⚠️ MODO MERGE INTELIGENTE ATIVADO:
Você está ADICIONANDO informações a um texto JÁ EXISTENTE. O usuário já escreveu/gravou o seguinte conteúdo:

--- CONTEÚDO EXISTENTE ---
${existingContent}
--- FIM DO CONTEÚDO EXISTENTE ---

REGRAS CRÍTICAS DE MERGE:
1. PRESERVE todo o conteúdo existente - NÃO remova nada
2. ADICIONE as novas informações do áudio/exame ao texto existente
3. EVITE redundâncias - se uma informação já existe, não repita
4. RESOLVA conflitos logicamente - se houver dados conflitantes, use a versão mais específica/completa
5. ORGANIZE de forma coerente - integre as informações de forma fluida
6. Se o nome do paciente já estiver no conteúdo existente, MANTENHA esse nome
7. COMBINE os diagnósticos, condutas e observações de ambas as fontes
${documentMergeFilesHint}
` : '';

    /** Alinhado a .cursor/skills/evolution-professional-action-items/SKILL.md — manter sincronizado. */
    const evolutionArtefactosPromptBlock = `
ARTEFACTOS (obrigatorio incluir as chaves; use false e arrays vazios se nao houver base no material fornecido — nao invente):
DEFINICAO DE professionalActions: pontos de acao do PROFISSIONAL obtidos por garimpo do audio interpretado, dos arquivos anexados e do texto da evolucao (conduta, technicalTranscription, transcricao_corrigida). Cada item e uma acao prescrita recomendada ou acordada no PRESENTE ou FUTURO proximo que o profissional deve lembrar agendar solicitar documentar ou acompanhar (ex marcar retorno encaminhar pedir exame registrar em prontuario ou planilha solicitar relato de acontecimentos quando houver seguimento pela equipe exercicio ou plano com frequencia quando a evolucao indicar monitorizacao pelo profissional).
NAO INCLUIR em professionalActions: texto para o paciente ler (use patientHandout); relato apenas passado sem proximo passo; diagnostico isolado sem acao associada; itens sem evidencia no material.
ORDEM DE GARIMPO: (1) falas e conduta no audio; (2) laudos ou anexos que impliquem proximo passo do profissional; (3) conduta e narrativa escrita da evolucao. Deduplicar mesma acao entre fontes.
- hasProfessionalActions: true quando existir pelo menos UM item concreto com base no material; nao deixar tudo vazio por economia de resposta.
- hasPatientEducation: true somente se houver orientacoes claras para o PACIENTE em linguagem simples.
- professionalActions: array de ate 20 objetos { "label": "texto curto", "type": "schedule_exam|message|spreadsheet|referral|nutrition_plan|custom", "rationale": "opcional", "priority": "low|medium|high", "dueHint": "opcional" }. NUNCA duplicar o conteudo de patientHandoutBullets.
- patientHandoutBullets: frases curtas para o PACIENTE (cuidados sinais de alerta adesao). Conteudo DIFERENTE de professionalActions.
- patientHandoutSummary: paragrafo opcional em linguagem acessivel para o paciente.
`;
    
    // Prompt diferente para quando temos apenas exames (sem áudio)
    const promptExamsOnly = `${mergeInstruction}Analise os arquivos de exame/laudo médico anexados e gere uma evolução clínica estruturada baseada nos dados encontrados.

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

FORMATO DE RESPOSTA (CRITICO):
Responda APENAS com um objeto JSON valido neste formato exato (sem markdown, sem negrito **, sem titulos ##, sem crases):
{
  "nome": "string ou vazio (extraido dos exames)",
  "idade": "string ou vazio (extraido dos exames)",
  "dataAtendimento": "DD/MM/AAAA (data mencionada nos exames/relato; se ausente, use ${currentDateBr})",
  "queixa": "string ou vazio (indicacao clinica do exame)",
  "diagnostico": "string ou vazio (conclusao dos exames)",
  "conduta": "string ou vazio (recomendacoes dos laudos)",
  "transcricao_corrigida": "texto da evolucao baseada nos exames",
  "technicalTranscription": "texto completo da evolucao baseada nos achados dos exames, em portugues formal e tecnico. SEM markdown. Apenas texto limpo e profissional. Nao repetir bloco de identificacao do paciente (nome/idade/perfil).",
  "examsAnalysis": "resumo detalhado dos achados clinicos dos exames: valores, referencias, conclusoes. SEM markdown, texto limpo e profissional",
  "clinicalMeta": { ... metadados clinicos conforme instrucao do CLINICAL TAGGER acima ... },
  "hasProfessionalActions": false,
  "hasPatientEducation": false,
  "professionalActions": [],
  "patientHandoutBullets": [],
  "patientHandoutSummary": ""
}
${evolutionArtefactosPromptBlock}
REGRA DE TEXTO LIMPO:
- NAO use Markdown (negrito **, titulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informacao nao estiver presente, use string vazia ""
- Nao invente informacoes que nao estao nos exames
- Nao inclua bloco de identificacao do paciente (nome/idade/perfil) em technicalTranscription/transcricao_corrigida; isso vai nos campos estruturados.
- NUNCA inicie technicalTranscription/transcricao_corrigida com "Paciente, X anos" ou variantes; comece direto pela anamnese/evolucao.
- OBRIGATORIO: Preencha o campo "clinicalMeta" conforme instrucao do CLINICAL TAGGER`;

    /** Modo documento: só anexos + merge — prompt curto e JSON mínimo (menos falhas e timeout). */
    const promptDocumentFileMergeOnly = `${mergeInstruction}
Leia o(s) anexo(s) (imagem ou PDF). Extraia texto e dados visíveis (valores, datas, nomes, achados de exames, comprovativos de pagamento, etc.).

Responda APENAS com um objeto JSON válido (sem markdown, sem crases). Use "" quando não houver dado.
{
  "nome": "",
  "idade": "",
  "dataAtendimento": "DD/MM/AAAA (data do atendimento mencionada nos anexos/conteudo; se ausente, use ${currentDateBr})",
  "queixa": "",
  "diagnostico": "",
  "conduta": "",
  "transcricao_corrigida": "Texto único em português formal que funde o CONTEÚDO EXISTENTE com o que extraiu dos anexos. Preserve o que já estava correto. Sem markdown.",
  "technicalTranscription": "Igual a transcricao_corrigida neste modo.",
  "examsAnalysis": "Resumo objetivo do que foi lido nos anexos.",
  "clinicalMeta": {},
  "hasProfessionalActions": false,
  "hasPatientEducation": false,
  "professionalActions": [],
  "patientHandoutBullets": [],
  "patientHandoutSummary": ""
}`;

    const promptWithAudio = `${mergeInstruction}Analise o seguinte texto transcrito de uma gravação médica. O texto pode conter erros de fonética, gramaticais e terminologia médica incorreta.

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

FORMATO DE RESPOSTA (CRITICO):
Responda APENAS com um objeto JSON valido neste formato exato (sem markdown, sem negrito **, sem titulos ##, sem crases):
{
  "nome": "string ou vazio",
  "idade": "string ou vazio",
  "dataAtendimento": "DD/MM/AAAA (se houver data mencionada no audio/anexos; senao, use ${currentDateBr})",
  "queixa": "string ou vazio",
  "diagnostico": "string ou vazio",
  "conduta": "string ou vazio",
  "transcricao_corrigida": "texto da evolucao tecnica (para compatibilidade - use o mesmo texto de technicalTranscription)",
  "technicalTranscription": "texto completo da evolucao reescrito e corrigido em portugues formal e tecnico, SEM markdown, SEM negrito, SEM titulos com ##. Apenas texto limpo e profissional. Nao repetir bloco de identificacao do paciente (nome/idade/perfil).",
  "examsAnalysis": "${filesToProcess.length > 0 ? 'resumo conciso dos achados clinicos dos exames anexados, valores de referencia, conclusoes dos laudos e correlacao com o audio. SEM markdown, texto limpo e profissional. Se os arquivos nao forem legiveis, use string vazia' : 'string vazia se nao houver exames anexados'}",
  "clinicalMeta": { ... metadados clinicos conforme instrucao do CLINICAL TAGGER ... },
  "hasProfessionalActions": false,
  "hasPatientEducation": false,
  "professionalActions": [],
  "patientHandoutBullets": [],
  "patientHandoutSummary": ""
}
${evolutionArtefactosPromptBlock}
REGRA DE TEXTO LIMPO:
- NAO use Markdown (negrito **, titulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informacao nao estiver presente, use string vazia ""
- Nao invente informacoes que nao estao no texto original
- Nao inclua bloco de identificacao do paciente (nome/idade/perfil) em technicalTranscription/transcricao_corrigida; isso vai nos campos estruturados.
- NUNCA inicie technicalTranscription/transcricao_corrigida com "Paciente, X anos" ou variantes; comece direto pela anamnese/evolucao.
${filesToProcess.length > 0 ? `- OBRIGATORIO: Se houver ${filesToProcess.length > 1 ? 'exames anexos' : 'exame anexo'}, preencha o campo "examsAnalysis" com os dados extraidos ${filesToProcess.length > 1 ? 'de todos os arquivos' : 'do arquivo'}. Mantenha "technicalTranscription" apenas com a evolucao do audio.` : ''}
- OBRIGATORIO: Preencha o campo "clinicalMeta" conforme instrucao do CLINICAL TAGGER no System Prompt

Texto a analisar:
Audio fornecido`;

    // Escolher o prompt correto
    const prompt =
      isExamsOnly && isMergeMode && filesToProcess.length > 0
        ? promptDocumentFileMergeOnly
        : isExamsOnly
          ? promptExamsOnly
          : promptWithAudio;

    // Gemini: parts[] só com objetos Part — nunca push(string) no prompt (400 API).
    const parts: Part[] = [];

    // 1. Prompt de texto (instruções)
    parts.push({ text: prompt });
    
    // 2. Arquivos convertidos (se houver)
    if (filesToProcess.length > 0) {
      const imageCount = filesToProcess.filter(f => f.mimeType.startsWith('image/')).length;
      const pdfCount = filesToProcess.filter(f => f.mimeType === 'application/pdf').length;
      console.log(`📤 [DEBUG] Enviando ${filesToProcess.length} arquivo(s) para o Gemini (${imageCount} imagem(ns), ${pdfCount} PDF(s))`);
      
      for (const file of filesToProcess) {
        const rawMime = (file.mimeType || "image/jpeg").toLowerCase().split(";")[0].trim();
        const mimeForApi = rawMime === "image/jpg" ? "image/jpeg" : rawMime || "image/jpeg";
        const filePart = {
          inlineData: {
            data: file.base64,
            mimeType: mimeForApi,
          },
        };
        parts.push(filePart);
        console.log(`  ✓ Adicionado ao payload: ${mimeForApi} (${file.base64.length} chars)`);
      }
    } else {
      console.log("📤 [DEBUG] Nenhum arquivo para enviar ao Gemini");
    }
    
    // 3. Objeto do Áudio (somente se houver áudio)
    let evolutionAudioPart: Part | null = null;
    if (audioBase64) {
      const rawMime = (audioMimeType || "audio/webm").split(";")[0]!.trim().toLowerCase();
      const mimeForAudio =
        rawMime === "audio/x-m4a" ? "audio/mp4" : rawMime === "audio/m4a" ? "audio/mp4" : rawMime;
      evolutionAudioPart = {
        inlineData: {
          data: audioBase64,
          mimeType: mimeForAudio || "audio/webm",
        },
      };
      parts.push(evolutionAudioPart);
      console.log(`📤 [DEBUG] Payload final: ${parts.length} part(s) (1 prompt + ${filesToProcess.length} arquivo(s) + 1 áudio)`);
    } else {
      console.log(`📤 [DEBUG] Payload final (SOMENTE EXAMES): ${parts.length} part(s) (1 prompt + ${filesToProcess.length} arquivo(s), SEM áudio)`);
    }

    // Evita timeout artificial em áudios mais longos (relato recorrente ~3 min).
    // Mantemos teto abaixo do maxDuration da rota para não estourar o serverless.
    const approxAudioBytes = approxBytesFromBase64(audioBase64);
    const multimodalTimeoutMs = audioBase64
      ? evolutionMultimodalTimeoutMs(approxAudioBytes)
      : 180_000;
    const useJsonMime = process.env.GEMINI_EVOLUTION_JSON_MIME === "1";

    const preferFastModelForLongAudio =
      !!audioBase64 && approxAudioBytes >= 6 * 1024 * 1024;
    const visionModelOrder = audioBase64
      ? getAudioMultimodalModelIds()
      : isExamsOnly && isMergeMode && filesToProcess.length > 0
        ? getDocumentMergeVisionModelIds()
        : preferFastModelForLongAudio
          ? getDocumentMergeVisionModelIds()
          : undefined;

    const examFileParts: Part[] = filesToProcess.map((file) => {
      const rawMime = (file.mimeType || "image/jpeg").toLowerCase().split(";")[0].trim();
      const mimeForApi = rawMime === "image/jpg" ? "image/jpeg" : rawMime || "image/jpeg";
      return {
        inlineData: { data: file.base64, mimeType: mimeForApi },
      };
    });

    const preferTwoPhasePipeline =
      !!evolutionAudioPart &&
      isLongEvolutionAudio({ approxAudioBytes, audioDurationSec });

    if (audioBase64) {
      console.log(
        `[generateEvolution] audioBytes≈${approxAudioBytes} durationSec=${audioDurationSec ?? "?"} timeoutMs=${multimodalTimeoutMs} twoPhase=${preferTwoPhasePipeline}`,
      );
    }

    let responseText: string;
    if (preferTwoPhasePipeline && evolutionAudioPart) {
      console.log("[generateEvolution] Áudio longo — pipeline 2 fases (transcrever → estruturar)");
      responseText = await generateEvolutionResponseViaTwoPhase({
        systemInstruction,
        prompt,
        audioPart: evolutionAudioPart,
        examFileParts,
        multimodalTimeoutMs,
      });
    } else {
      try {
        const { result, modelUsed } = await generateContentSafeWithModelFallback(
          {
            systemInstruction,
            generationConfig: {
              maxOutputTokens: 8192,
              ...(useJsonMime ? { responseMimeType: "application/json" as const } : {}),
            },
          },
          parts,
          multimodalTimeoutMs,
          visionModelOrder,
        );
        console.log(`[generateEvolution] Multimodal OK com modelo: ${modelUsed}`);
        responseText = result.response.text();
      } catch (multimodalErr) {
        if (evolutionAudioPart && shouldTryEvolutionTwoPhaseFallback(multimodalErr)) {
          console.warn(
            "[generateEvolution] Multimodal falhou; tentativa em 2 fases…",
            multimodalErr instanceof Error ? multimodalErr.message : multimodalErr,
          );
          responseText = await generateEvolutionResponseViaTwoPhase({
            systemInstruction,
            prompt,
            audioPart: evolutionAudioPart,
            examFileParts,
            multimodalTimeoutMs,
          });
          console.log("[generateEvolution] Sucesso via fallback 2 fases");
        } else {
          throw multimodalErr;
        }
      }
    }
    const cleanedText = responseText
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .replace(/^\s*```\s*\n?/gm, "")
      .trim();

    const jsonSlice =
      extractFirstJsonObject(cleanedText) ?? cleanedText.match(/\{[\s\S]*\}/)?.[0] ?? null;
    if (!jsonSlice) {
      console.error(
        "[generateEvolution] Resposta sem objeto JSON:",
        cleanedText.slice(0, 600),
      );
      throw new Error(
        "A IA não devolveu um formato reconhecível. Tente novamente ou use outro ficheiro.",
      );
    }

    let data: ExtractedPatientData & Record<string, unknown>;
    try {
      data = JSON.parse(jsonSlice) as ExtractedPatientData & Record<string, unknown>;
    } catch (parseErr) {
      console.error(
        "[generateEvolution] JSON.parse falhou:",
        parseErr,
        jsonSlice.slice(0, 800),
      );
      throw new Error(
        "A IA devolveu uma resposta inválida. Tente de novo ou use um PDF/imagem mais pequeno.",
      );
    }
    
    // Garantir compatibilidade: se technicalTranscription existir, use-o para transcricao_corrigida
    // Senão, use o formato antigo (transcricao_corrigida)
    if (data.technicalTranscription && !data.transcricao_corrigida) {
      data.transcricao_corrigida = data.technicalTranscription;
    } else if (!data.technicalTranscription && data.transcricao_corrigida) {
      data.technicalTranscription = data.transcricao_corrigida;
    }

    // Áudio longo: se a IA devolveu JSON sem transcrição útil, tentar pipeline 2 fases uma vez.
    if (
      audioBase64 &&
      evolutionAudioPart &&
      !hasUsableEvolutionTranscription(data) &&
      !preferTwoPhasePipeline
    ) {
      console.warn(
        "[generateEvolution] Resposta sem transcrição útil — retry via pipeline 2 fases",
      );
      const retryText = await generateEvolutionResponseViaTwoPhase({
        systemInstruction,
        prompt,
        audioPart: evolutionAudioPart,
        examFileParts,
        multimodalTimeoutMs,
      });
      const retryCleaned = retryText
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .replace(/^\s*```\s*\n?/gm, "")
        .trim();
      const retrySlice =
        extractFirstJsonObject(retryCleaned) ?? retryCleaned.match(/\{[\s\S]*\}/)?.[0] ?? null;
      if (retrySlice) {
        try {
          const retryData = JSON.parse(retrySlice) as ExtractedPatientData & Record<string, unknown>;
          if (hasUsableEvolutionTranscription(retryData)) {
            data = retryData;
            if (data.technicalTranscription && !data.transcricao_corrigida) {
              data.transcricao_corrigida = data.technicalTranscription;
            } else if (!data.technicalTranscription && data.transcricao_corrigida) {
              data.technicalTranscription = data.transcricao_corrigida;
            }
          }
        } catch {
          /* mantém data original */
        }
      }
    }

    if (audioBase64 && !hasUsableEvolutionTranscription(data)) {
      throw new Error(
        "A transcrição do áudio não foi gerada. Tente gravar novamente ou divida a consulta em partes menores.",
      );
    }
    
    // Garantir que examsAnalysis exista (mesmo que vazio)
    if (!data.examsAnalysis) {
      data.examsAnalysis = '';
    }

    const { professionalActions, patientHandout } = parseAndSanitizeEvolutionArtifacts(data);

    // NOTA: Pacientes NÃO são mais criados aqui. A criação/vinculação acontece apenas
    // no saveEvolution (patient.ts), quando o PDF é gerado. Isso evita "pacientes fantasma":
    // ao vincular uma evolução a um paciente existente (aviso de nome similar), não deve
    // existir outro paciente criado prematuramente com nome parecido (ex: Lourenço).
    let patientMessage = "";
    if (data.nome) {
      patientMessage = `Paciente "${data.nome}" identificado no áudio.`;
    } else {
      patientMessage = "Paciente não identificado no áudio.";
    }

    return {
      ...data,
      professionalActions,
      patientHandout,
      patientMessage,
    };
  } catch (error) {
    console.error("Erro na IA ou Banco:", error);
    return {
      error: formatAiProviderErrorForUser(error),
    };
  }
}

// Extrai métricas clínicas estruturadas ("Evolução Visual") a partir das evoluções de um paciente
export async function extractVisualMetricsForPatient(
  patientId: string
): Promise<VisualMetric[]> {
  try {
    const dbUserId = await getAuthenticatedDbUserId();
    if (!dbUserId) {
      return [];
    }

    const patient = await prisma.patient.findFirst({
      where: { id: patientId, userId: dbUserId },
      include: {
        evolutions: {
          orderBy: { date: "asc" },
          take: 20, // evoluções para contexto
        },
      },
    });

    if (!patient || patient.evolutions.length === 0) {
      return [];
    }

    const model = getGeminiModel({
      systemInstruction: `Você é um assistente clínico especializado em transformar evoluções em MÉTRICAS QUANTITATIVAS.

TAREFA: Ler a sequência de evoluções de um mesmo paciente e gerar MÉTRICAS NUMÉRICAS que representem a evolução ao longo do tempo, usando a ESCALA QUE FIZER SENTIDO para cada medida (não force tudo para 0–10).

EXEMPLOS DE NOME DE MÉTRICAS:
- "EVA (0–10)" ou "Dor (EVA)"
- "Pontuação/questionário (total)"
- "Mobilidade", "Força", "1RM estimado (kg)"
- "Função Global", "Qualidade do Sono", "Adesão ao Tratamento"

REGRAS:
1. O campo "value" deve ser um número coerente com o nome da métrica e o texto da evolução (pode ser > 10, ex.: totais de questionário, cargas, repetições).
2. Se usar EVA ou escala 0–10, mantenha o valor dentro desse intervalo apenas para essa métrica.
3. A data da métrica deve ser coerente com a evolução de origem.
4. Não invente datas futuras.
5. Use no máximo 5 tipos diferentes de métricas por paciente para manter o gráfico legível.
6. Só gere métricas quando houver informação mínima para isso.

FORMATO EXATO DE RESPOSTA (JSON PURO):
{
  "metrics": [
    {
      "name": "Exemplo de métrica",
      "value": 3.5,
      "date": "2026-03-18",
      "sourceEvolutionId": "evolution-id-1"
    }
  ]
}

NÃO use markdown, não use comentários, não adicione texto fora do JSON.`,
    });

    const evolutionsSummary = patient.evolutions
      .map((ev) => {
        const dateIso = ev.date.toISOString().split("T")[0];
        const content = (ev.content || "").slice(0, 1200);
        return `- ID: ${ev.id}\n  Data: ${dateIso}\n  Texto: ${content}`;
      })
      .join("\n\n");

    const prompt = `Paciente: ${patient.name}
Diagnóstico principal (se houver): ${patient.diagnosis || "não informado"}

Evoluções (da mais antiga para a mais recente):

${evolutionsSummary}

Gerar as métricas conforme o formato JSON especificado.`;

    const result = await generateContentSafe(model, prompt, 60_000, 1);
    let text = result.response.text().trim();

    text = text
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      text = jsonMatch[0];
    }

    const parsed = JSON.parse(text) as { metrics?: VisualMetric[] };
    if (!parsed.metrics || !Array.isArray(parsed.metrics)) {
      return [];
    }

    return parsed.metrics
      .filter(
        (m) =>
          typeof m.name === "string" &&
          typeof m.value === "number" &&
          Number.isFinite(m.value) &&
          typeof m.date === "string"
      )
      .map((m) => {
        const v = Math.max(-1e7, Math.min(1e7, m.value));
        return {
          name: m.name.trim(),
          value: v,
          date: m.date.split("T")[0],
          sourceEvolutionId: m.sourceEvolutionId,
        };
      });
  } catch (error) {
    console.error("[extractVisualMetricsForPatient] Erro:", error);
    return [];
  }
}

