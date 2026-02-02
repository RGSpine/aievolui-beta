"use server";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";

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
  queixa: string;
  diagnostico: string;
  conduta: string;
  transcricao_corrigida: string;
  technicalTranscription?: string; // Transcricao tecnica (evolucao)
  examsAnalysis?: string; // Analise de exames complementares
  clinicalMeta?: ClinicalMeta; // Metadados clinicos extraidos pela IA
}

// Funcao para gerar instrucoes de extracao de metadados baseadas na profissao
function getClinicalTaggingInstruction(profession: string | null): string {
  const professionLower = (profession || '').toLowerCase();
  
  // Regras gerais para todas as profissoes
  const regrasGerais = `
REGRAS CRITICAS PARA CLINICAL TAGGER:
1. EXTRAIA APENAS DIAGNOSTICOS - NAO extraia tratamentos/condutas
2. Use 1-3 palavras por campo (maximo 20 caracteres)
3. Remova codigos CID-10 do texto (ex: "Lombalgia" e nao "Lombalgia M54.5")
4. Use termos PADRONIZADOS: Lombalgia, Tendinite, Artrose, Bursite, etc.
5. Para regiao: use apenas o nome anatomico (Joelho, Ombro, Tornozelo)
6. NAO INCLUA: exercicios, terapias, mobilizacao, fortalecimento, cinesioterapia
7. Se nao houver diagnostico claro, deixe o campo VAZIO`;
  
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
  "regiao": "UMA regiao anatomica (ex: Joelho, Ombro, Coluna Lombar, Tornozelo, Quadril, Punho)",
  "diagnostico": "UMA condicao principal (ex: Tendinite, Lombalgia, Entorse, Artrose, Bursite)",
  "tipo": "categoria geral (ex: Musculoesqueletico, Neurologico, Pos-operatorio, Esportivo)"
}

EXEMPLOS CORRETOS:
- "regiao": "Tornozelo" (NAO "Tendao de Aquiles, Musculatura da Perna")
- "diagnostico": "Tendinopatia Aquiles" (NAO "Tendinite Insercional do Tendao")
- "tipo": "" (deixe vazio - NAO coloque tratamentos como Cinesioterapia)

EXEMPLOS DO QUE NAO COLOCAR:
- Cinesioterapia, Fortalecimento, Exercicios, Terapia Manual, Mobilizacao
- Termos cortados como "Tendao de" sem completar
- Descricoes longas de musculos`;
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
  "quadro": "condicao principal (ex: Depressao, Ansiedade, TDAH, Burnout, Luto)",
  "foco": "tema central (ex: Trabalho, Familia, Relacionamento, Autoestima)",
  "abordagem": "tipo de terapia (ex: TCC, Psicanalise, Humanista, Sistemica)"
}`;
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
  "diagnostico": "condicao principal (ex: Obesidade, Diabetes, Hipertensao, Dislipidemia)",
  "conduta": "plano resumido (ex: Dieta Low Carb, Reeducacao, Suplementacao)",
  "status": "situacao (ex: Controle, Investigacao, Acompanhamento)"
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
  "regiao": "area de foco (ex: Molar, Incisivo, Voz, Degluticao, ATM)",
  "procedimento": "tipo de procedimento (ex: Restauracao, Extracao, Terapia Vocal)",
  "tipo": "categoria (ex: Endodontia, Periodontia, Disfonia, Disfagia)"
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
  "especie": "tipo de animal (ex: Canino, Felino, Equino, Ave, Bovino)",
  "sistema": "sistema afetado (ex: Digestivo, Respiratorio, Pele, Locomotor)",
  "diagnostico": "condicao principal (ex: Dermatite, Otite, Gastrite, Fratura)"
}`;
  }
  
  // Profissao nao mapeada - usar formato generico
  return `
EXTRACAO DE METADADOS CLINICOS (CLINICAL TAGGER):
${regrasGerais}

Extraia do DIAGNOSTICO/CONCLUSAO e preencha:
"clinicalMeta": {
  "regiao": "area anatomica principal (1-2 palavras)",
  "diagnostico": "condicao identificada (1-3 palavras)",
  "tipo": "categoria do atendimento (1-2 palavras)"
}`;
}

// Lista de termos de TRATAMENTO que NAO devem virar tags (foco em DIAGNOSTICO)
const EXCLUDED_TREATMENT_TERMS = new Set([
  'cinesioterapia', 'fortalecimento', 'exercicios', 'terapia manual',
  'mobilizacao', 'alongamento', 'eletroterapia', 'tens', 'ultrassom',
  'laser', 'crioterapia', 'massagem', 'avaliacao', 'orientacoes',
  'musculoesqueletico', 'neurologico', 'pos-operatorio', 'esportivo',
]);

// Mapeamento de DIAGNOSTICOS para termos padronizados e curtos
const DIAGNOSIS_NORMALIZE_MAP: Record<string, string> = {
  // Tendao de Aquiles
  'tendao de aquiles': 'Tendinopatia Aquiles',
  'tendinite aquiles': 'Tendinopatia Aquiles',
  'tendinopatia aquiles': 'Tendinopatia Aquiles',
  'tendinite insercional': 'Tendinopatia Aquiles',
  'tendinopatia insercional': 'Tendinopatia Aquiles',
  
  // Coluna
  'lombalgia': 'Lombalgia',
  'dor lombar': 'Lombalgia',
  'cervicalgia': 'Cervicalgia',
  'dor cervical': 'Cervicalgia',
  'dorsalgia': 'Dorsalgia',
  'hernia de disco': 'Hernia Discal',
  'hernia discal': 'Hernia Discal',
  'protrusao discal': 'Protrusao Discal',
  
  // Dor muscular
  'dor miofascial': 'Sindrome Miofascial',
  'sindrome miofascial': 'Sindrome Miofascial',
  'ponto gatilho': 'Sindrome Miofascial',
  
  // Ombro
  'sindrome do manguito': 'Lesao Manguito Rotador',
  'manguito rotador': 'Lesao Manguito Rotador',
  'capsulite adesiva': 'Capsulite Adesiva',
  'ombro congelado': 'Capsulite Adesiva',
  
  // Joelho
  'condromalacia': 'Condromalacia Patelar',
  'condropatia patelar': 'Condromalacia Patelar',
  'sindrome patelofemoral': 'Sindrome Patelofemoral',
  'lesao lca': 'Lesao LCA',
  'ruptura lca': 'Lesao LCA',
  'gonartrose': 'Gonartrose',
  
  // Tornozelo/Pe
  'fascite plantar': 'Fascite Plantar',
  'entorse tornozelo': 'Entorse Tornozelo',
  
  // Psicologia
  'depressao': 'Depressao',
  'ansiedade': 'Ansiedade',
  'burnout': 'Burnout',
  'tdah': 'TDAH',
  
  // Nutricao/Medicina
  'obesidade': 'Obesidade',
  'diabetes': 'Diabetes',
  'hipertensao': 'Hipertensao',
};

// Funcao para verificar se e termo de tratamento (excluir)
function isExcludedTreatmentTerm(tag: string): boolean {
  const lower = tag.toLowerCase().trim();
  if (EXCLUDED_TREATMENT_TERMS.has(lower)) return true;
  
  // Verificar keywords de tratamento
  const keywords = ['exercicio', 'terapia', 'tratamento', 'sessao', 'orientac', 'alongamento'];
  for (const kw of keywords) {
    if (lower.includes(kw)) return true;
  }
  return false;
}

// Funcao para normalizar uma tag de DIAGNOSTICO
function normalizeTag(tag: string): string | null {
  // Remover codigos CID-10 (ex: M54.5, S83.5)
  let normalized = tag.replace(/\s*\([A-Z]\d{2}(\.\d{1,2})?\)/g, '').trim();
  normalized = normalized.replace(/\s+[A-Z]\d{2}(\.\d{1,2})?$/g, '').trim();
  
  // Excluir termos de tratamento
  if (isExcludedTreatmentTerm(normalized)) {
    return null;
  }
  
  // Excluir tags incompletas
  const lower = normalized.toLowerCase();
  if (lower === 'tendao de' || lower === 'tendao' || lower.length < 4) {
    return null;
  }
  
  // Verificar mapeamento de diagnosticos
  if (DIAGNOSIS_NORMALIZE_MAP[lower]) {
    return DIAGNOSIS_NORMALIZE_MAP[lower];
  }
  
  // Verificar correspondencia parcial
  for (const [key, value] of Object.entries(DIAGNOSIS_NORMALIZE_MAP)) {
    if (lower.includes(key) || key.includes(lower)) {
      return value;
    }
  }
  
  // Limitar tamanho SEM cortar palavras
  if (normalized.length > 25) {
    const words = normalized.split(/[\s,]+/).filter(w => w.length > 0);
    let result = '';
    for (const word of words) {
      if ((result + ' ' + word).trim().length <= 25) {
        result = (result + ' ' + word).trim();
      } else {
        break;
      }
    }
    normalized = result || words[0];
  }
  
  // Capitalizar
  normalized = normalized
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
  
  return normalized;
}

// Funcao para extrair tags do clinicalMeta (apenas DIAGNOSTICOS)
function extractTagsFromMeta(meta: ClinicalMeta | undefined): string[] {
  if (!meta) return [];
  
  const tags: string[] = [];
  const seenTags = new Set<string>();
  
  // Prioridade: diagnostico/quadro primeiro, depois regiao
  // NAO incluir 'tipo', 'intervencao', 'conduta' (sao tratamentos)
  const priorityKeys = ['diagnostico', 'quadro', 'regiao', 'sistema', 'patologia'];
  
  for (const key of priorityKeys) {
    const value = meta[key];
    if (value && typeof value === 'string' && value.trim() !== '') {
      const normalized = normalizeTag(value.trim());
      
      // Apenas incluir se nao foi excluido e nao e duplicata
      if (normalized && normalized.length >= 3 && !seenTags.has(normalized.toLowerCase())) {
        seenTags.add(normalized.toLowerCase());
        tags.push(normalized);
      }
    }
  }
  
  // Limitar a 2 tags por evolucao (mais limpo)
  return tags.slice(0, 2);
}

export async function generateEvolution(
  audioBase64: string | null, // Agora pode ser null para processar apenas exames
  examFile?: { base64: string; mimeType: string; fileName: string } | null,
  examFiles?: { base64: string; mimeType: string; fileName: string }[] | string[]
): Promise<ExtractedPatientData & { patientMessage?: string } | { error: string }> {
  try {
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

INSTRUCAO FINAL - EXAMES ANEXOS:
Se voce receber arquivos visuais ou PDFs junto com o audio, processe-os separadamente.
A transcricao tecnica do audio deve ir no campo 'technicalTranscription'.
A analise dos exames anexados deve ir no campo 'examsAnalysis' (texto limpo e profissional, sem markdown).
Se nao houver arquivos legiveis, deixe 'examsAnalysis' como string vazia.

${clinicalTaggingInstruction}`;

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

FORMATO DE RESPOSTA (CRITICO):
Responda APENAS com um objeto JSON valido neste formato exato (sem markdown, sem negrito **, sem titulos ##, sem crases):
{
  "nome": "string ou vazio (extraido dos exames)",
  "idade": "string ou vazio (extraido dos exames)",
  "queixa": "string ou vazio (indicacao clinica do exame)",
  "diagnostico": "string ou vazio (conclusao dos exames)",
  "conduta": "string ou vazio (recomendacoes dos laudos)",
  "transcricao_corrigida": "texto da evolucao baseada nos exames",
  "technicalTranscription": "texto completo da evolucao baseada nos achados dos exames, em portugues formal e tecnico. SEM markdown. Apenas texto limpo e profissional",
  "examsAnalysis": "resumo detalhado dos achados clinicos dos exames: valores, referencias, conclusoes. SEM markdown, texto limpo e profissional",
  "clinicalMeta": { ... metadados clinicos conforme instrucao do CLINICAL TAGGER acima ... }
}

REGRA DE TEXTO LIMPO:
- NAO use Markdown (negrito **, titulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informacao nao estiver presente, use string vazia ""
- Nao invente informacoes que nao estao nos exames
- OBRIGATORIO: Preencha o campo "clinicalMeta" conforme instrucao do CLINICAL TAGGER`;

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

FORMATO DE RESPOSTA (CRITICO):
Responda APENAS com um objeto JSON valido neste formato exato (sem markdown, sem negrito **, sem titulos ##, sem crases):
{
  "nome": "string ou vazio",
  "idade": "string ou vazio",
  "queixa": "string ou vazio",
  "diagnostico": "string ou vazio",
  "conduta": "string ou vazio",
  "transcricao_corrigida": "texto da evolucao tecnica (para compatibilidade - use o mesmo texto de technicalTranscription)",
  "technicalTranscription": "texto completo da evolucao reescrito e corrigido em portugues formal e tecnico, SEM markdown, SEM negrito, SEM titulos com ##. Apenas texto limpo e profissional",
  "examsAnalysis": "${filesToProcess.length > 0 ? 'resumo conciso dos achados clinicos dos exames anexados, valores de referencia, conclusoes dos laudos e correlacao com o audio. SEM markdown, texto limpo e profissional. Se os arquivos nao forem legiveis, use string vazia' : 'string vazia se nao houver exames anexados'}",
  "clinicalMeta": { ... metadados clinicos conforme instrucao do CLINICAL TAGGER ... }
}

REGRA DE TEXTO LIMPO:
- NAO use Markdown (negrito **, titulos ##, listas com -, etc.)
- Use texto limpo e profissional
- Se alguma informacao nao estiver presente, use string vazia ""
- Nao invente informacoes que nao estao no texto original
${filesToProcess.length > 0 ? `- OBRIGATORIO: Se houver ${filesToProcess.length > 1 ? 'exames anexos' : 'exame anexo'}, preencha o campo "examsAnalysis" com os dados extraidos ${filesToProcess.length > 1 ? 'de todos os arquivos' : 'do arquivo'}. Mantenha "technicalTranscription" apenas com a evolucao do audio.` : ''}
- OBRIGATORIO: Preencha o campo "clinicalMeta" conforme instrucao do CLINICAL TAGGER no System Prompt

Texto a analisar:
Audio fornecido`;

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
    
    // Salvar pacientes vinculados ao usuario logado (ou null se nao estiver logado)
    if (data.nome) {
      // Buscar paciente do usuario logado (case-insensitive)
      const whereCondition = loggedUserId 
        ? { name: { equals: data.nome, mode: 'insensitive' as const }, userId: loggedUserId }
        : { name: { equals: data.nome, mode: 'insensitive' as const } };
      
      const allPatients = await prisma.patient.findMany({
        where: whereCondition,
      });
      
      let patient = allPatients.find(
        (p) => p.name.toLowerCase() === data.nome.toLowerCase()
      );

      if (!patient) {
        // SEGURANCA: Só criar paciente se tiver usuario logado
        if (!loggedUserId) {
          console.warn(`[AI] Tentativa de criar paciente sem usuario logado: ${data.nome}`);
          patientMessage = `Paciente "${data.nome}" não foi cadastrado (usuário não autenticado)`;
        } else {
          console.log(`Criando novo paciente: ${data.nome} (userId: ${loggedUserId})`);
          patient = await prisma.patient.create({
            data: {
              userId: loggedUserId, // Vincular ao usuario logado
              name: data.nome,
              age: data.idade !== "Não informado" ? data.idade : null,
            },
          });
          patientMessage = `Novo paciente "${data.nome}" cadastrado com sucesso!`;
        }
      } else {
        // SEGURANCA: NAO roubar pacientes de outros usuarios
        // Apenas informar que o paciente foi identificado
        patientMessage = `Paciente "${data.nome}" identificado.`;
      }

      if (patient) {
        // Criar conteudo estruturado para salvar
        const content = `QUEIXA PRINCIPAL:\n${data.queixa || "Nao informado"}\n\nDIAGNOSTICO:\n${data.diagnostico || "Nao informado"}\n\nCONDUTA:\n${data.conduta || "Nao informado"}`;

        // Extrair tags do clinicalMeta
        const tags = extractTagsFromMeta(data.clinicalMeta);
        console.log(`[Clinical Tagger] Tags extraidas: ${tags.join(', ') || 'nenhuma'}`);

        await prisma.evolution.create({
          data: {
            patientId: patient.id,
            content: data.transcricao_corrigida,
            rawData: data.transcricao_corrigida, // Transcricao bruta original
            tags: tags,
            clinicalMeta: data.clinicalMeta || undefined,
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
