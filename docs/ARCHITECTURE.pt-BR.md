# Arquitetura de IA — AI.Evolui

> Escopo: este documento descreve **somente o que existe no código**. Quando uma capacidade está ausente, isso é dito explicitamente. Os caminhos de arquivo são relativos à raiz do repositório; toda afirmação pode ser rastreada às fontes referenciadas.

## 1. Visão geral

O AI.Evolui é uma aplicação Next.js 16 (App Router) para documentação clínica e cuidado com o paciente, com duas superfícies de IA: o fluxo do profissional (B2B), que transforma o áudio de uma consulta (ou texto escrito) em evolução clínica estruturada e documentos gerados, e o fluxo do paciente (B2C, "Mapa de Saúde"), que ingere gravações de consultas, relatos escritos/falados e perguntas. Todo o trabalho generativo roda no servidor, por Server Actions e rotas de API, usando **Google Gemini** como LLM primário (duas faixas de modelo: `gemini-3.8-flash` para tarefas "avançadas" e `gemini-3.5-flash-lite` para tarefas rápidas/baratas, configuráveis via `GEMINI_MODEL` / `GEMINI_FAST_MODEL`), **DeepSeek** (`deepseek-v4-flash` por padrão) como fallback somente-texto quando o Gemini falha e, opcionalmente, um STT de diarização acústica (Deepgram ou OpenAI Whisper, desligado por padrão). A geração de texto clínico é envolvida por uma camada determinística anti-alucinação (`src/lib/clinical-harness.ts`), orquestrada por um classificador de risco sem LLM (`R0/R1/R2`) e com orçamento de contexto por camada, além de rate limiting e orçamento de tokens em Redis. A recuperação é **híbrida, não um RAG completo**: o histórico do paciente é recuperado por sinais estruturados (domínio JSON), lexicais e semânticos via pgvector, mas o pgvector só guarda os vetores de `HealthJournalEntry` (uma coluna, índice HNSW, 512 dimensões) e **nenhum embedding é gravado no caminho da requisição** — os vetores só existem depois de rodar o script de backfill. As evidências científicas são reais, porém delimitadas: PubMed E-utilities, Perplexity Sonar e Consensus (opcional) atrás de uma cota mensal; **não existe integração com a Cochrane nem um componente de "crivo de evidências científicas"** no código.

## 2. Diagramas

### 2.1 Arquitetura geral

```mermaid
flowchart LR
  subgraph Client["Navegador / App mobile (Next.js + Expo)"]
    PRO_UI["UI do profissional\n(dashboard, new-evolution, clinical-chat, documentos)"]
    B2C_UI["UI do paciente\n(Mapa de Saúde, chat, diário)"]
  end

  subgraph Edge["Borda (proxy.ts -> edge-ratelimit.ts)"]
    RL_EDGE["Rate limit Upstash/KV\n(fail-closed para auth/IA em prod)"]
  end

  subgraph Server["Servidor Next.js (Server Actions + API routes, maxDuration até 300s)"]
    ACTIONS["Server Actions\nai.ts, patient.ts, generated-documents.ts,\nb2c-health.ts, clinical-chat.ts"]
    API["API routes\n/api/evolution, /api/clinical-chat,\n/api/b2c/*, /api/v1/*"]
    ORCH["AI Orchestrator\nclassifyProOrchestratorRisk / classifyB2cOrchestratorRisk\nmodel-route, token-budget"]
    HARNESS["Harness clínico\npolítica de prompt estrita, Zod, auditoria de grounding,\nminimização LGPD"]
    RAG["Recuperação de histórico (T3.5)\nestruturado + lexical + pgvector"]
    EV["Pipeline de evidências\nPubMed / Perplexity / Consensus"]
  end

  subgraph Providers["Provedores externos"]
    GEM["API Google Gemini\ngemini-3.8-flash / gemini-3.5-flash-lite"]
    DS["API DeepSeek\ndeepseek-v4-flash (fallback texto)"]
    STT["STT opcional de diarização\nDeepgram nova-2 / OpenAI whisper-1"]
    EVID["PubMed E-utilities\nPerplexity Sonar\nConsensus API (opcional)"]
  end

  subgraph Data["Persistência"]
    PG[("PostgreSQL (Prisma)\nPatient, Evolution, PatientExam,\nClinicalSummary, HealthJournalEntry,\nPatientChatMessage, ...")]
    PGV[("Coluna pgvector\nHealthJournalEntry.embedding vector(512)\níndice HNSW cosine")]
    SB[("Supabase Storage\nbucket patient-exams (privado, URLs assinadas)")]
    REDIS[("Upstash/Vercel KV Redis\nrate limits, orçamento de tokens, cache semântico")]
  end

  PRO_UI --> RL_EDGE
  B2C_UI --> RL_EDGE
  RL_EDGE --> ACTIONS
  RL_EDGE --> API
  ACTIONS --> ORCH
  API --> ORCH
  ORCH --> HARNESS
  HARNESS --> GEM
  HARNESS --> DS
  ACTIONS --> STT
  ORCH --> EV --> EVID
  ORCH --> RAG --> PGV
  RAG --> PG
  GEM --> PG
  DS --> PG
  ACTIONS --> PG
  ACTIONS --> SB
  ORCH --> REDIS
```

Observação: os diagramas descrevem o fluxo, não a frequência de chamada. Nem todo componente é usado em todo caminho de requisição (ex.: a coluna pgvector não é preenchida na escrita — ver §2.3 e §5).

### 2.2 Fluxo do profissional: áudio → documento estruturado

```mermaid
sequenceDiagram
  autonumber
  participant U as Profissional (navegador)
  participant R as /api/evolution ou runEvolutionFromPayload
  participant H as evolution-hybrid.ts
  participant G as ai.ts::generateEvolution
  participant M as Gemini multimodal (áudio)
  participant T as Gemini Flash (fase 1: transcrição)
  participant D as DeepSeek (fallback texto)
  participant HC as clinical-harness.ts
  participant DB as Prisma/Postgres
  participant S as Supabase Storage

  U->>R: áudio (base64 ou storage path) + audioDurationSec (+ eventual arquivo de exame)
  R->>R: enforceAiBillingRateLimit (min/hora, Redis)
  R->>H: shouldUseAsyncAudioMode? (>=180s ou >=4MB -> 202 + jobId + worker)
  H->>G: generateEvolution(audio, examFiles, existingContent,...)
  G->>G: rate limit + gate de plano (análise de imagem de exame: PREMIUM+ via canAnalyzeImages; save aplica maxEvolutions)
  alt áudio < 4 min / curto
    G->>M: chamada única: prompt (âncora transcricaoLiteral anti-alucinação) + áudio (+ arquivos)
    M-->>G: JSON { transcricaoLiteral, technicalTranscription, queixa, diagnostico, conduta, artefatos... }
  else áudio >= 4 min OU sobrecarga/timeout OR JSON inválido
    G->>T: Fase 1: transcrever áudio (getAudioMultimodalModelIds: rápido primeiro)
    T-->>G: texto literal transcrito
    G->>G: Fase 2: monta prompt JSON com transcrição (+ partes de arquivo)
    G->>D: se só há texto e DEEPSEEK configurado -> JSON via DeepSeek
    D-->>G: texto JSON (fallback: cadeia Gemini multimodal)
  end
  G->>HC: normaliza nulos/placeholders + auditClinicalFields (colapsa siglas inventadas, sinaliza termos sem lastro) + weakSentenceWarnings
  HC-->>G: campos com grounding + groundingWarnings
  G->>G: parseAndSanitizeEvolutionArtifacts (professionalActions, patientHandout, medications, commercialCarePlan)
  G-->>U: ExtractedPatientData (rascunho, não persistido)
  U->>DB: saveEvolution(payload) -> linha Evolution (content, tags, artefatos)
  U->>S: documentos gerados enviados ao bucket patient-exams (source=AI_GENERATED)
  U->>DB: linha PatientExam (aiSummary, storagePath)
```

Regras de prompt em `generateEvolution` (`src/app/actions/ai.ts`): política de extração estrita (`CLINICAL_STRICT_EXTRACTION_POLICY`), CID-10 apenas para condições nomeadas pelo profissional, não expandir siglas não faladas, lista obrigatória de `termosLiterais` e salvaguarda veterinário-vs-humano. Os IDs de modelo ficam centralizados em `src/lib/gemini.ts` (IDs depreciados são rejeitados mesmo vindos do env, logados e substituídos).

### 2.3 Fluxo do paciente: gravação de consulta, relatos e perguntas (detalhes do RAG)

```mermaid
sequenceDiagram
  autonumber
  participant P as Paciente (UI B2C / API)
  participant IN as /api/b2c/health-intake (+ chunk)
  participant TR as patient-transcribe-chunks.ts
  participant DG as Deepgram/OpenAI opcional (diarização)
  participant GM as Gemini Flash
  participant G2 as Gemini Flash (estruturação do intake)
  participant DB as Prisma/Postgres
  participant CH as /api/b2c/health-chat
  participant RT as history-retrieval-query.ts (T3.5)
  participant EMB as Gemini gemini-embedding-001 (512d)
  participant PG as pgvector (HealthJournalEntry.embedding)

  P->>IN: áudio da consulta (até 25MB / 40min) + imagens de exame opcionais
  IN->>TR: transcribeLongConsultation(buffer, durationSec, expectedSpeakers)
  alt STT_DIARIZATION_* configurado
    TR->>DG: POST áudio -> segmentos diarizados (speaker_00..)
    DG-->>TR: segmentos -> turnos [P:]/[A:] (mapa de falantes heurístico, confiança low/high)
  else padrão
    TR->>TR: planAudioWindowsWithProbe (janelas de 2MB, até 16, sobreposição 3s)
    TR->>GM: transcreve cada janela (máx 2 em paralelo), turnos [P:]/[A:]/[?:]
    GM-->>TR: texto literal das janelas -> consolidateWindowRoles -> diarizeTranscript
  end
  TR-->>IN: transcrição literal (com [P:]/[A:]/[?:], janelas com falha marcadas)
  IN->>G2: prompt de intake estruturado (política estrita do paciente + contexto de cuidado + regras de falante)
  G2-->>IN: JSON { translatedExplanation, professionalName, specialty, recommendations, attentionPoints, orientations, panoramaSnippet, tasks, references }
  IN->>IN: groundPatientIntake (remove bullets/tarefas/snippet sem lastro)
  IN->>DB: ClinicalSummary.create(originalText, translatedExplanation, structured, tasks)
  IN->>DB: atualiza HealthProfile.healthPanorama (merge)
  IN-)IN: runPatientHealthManager (Flash + DeepSeek, atualização assíncrona de memória)

  P->>CH: pergunta (texto ou áudio -> transcribePatientMedia)
  CH->>CH: classifyB2cOrchestratorRisk (R0/R1/R2) + cache semântico (trigrama, só FAQ)
  CH->>DB: buildHealthContextBlock (summaries, tarefas, diário, check-ins diários, linha do tempo, baseline)
  CH->>RT: somente se houver intenção de recuperação (período/tendência/domínio/histórico)
  RT->>DB: onda 1: diário por domínio (JSONB) + recentes; onda 2: diários recentes + ClinicalSummary
  RT->>EMB: embedQuery(pergunta) [somente se GEMINI_API_KEY]
  EMB-->>RT: vetor 512d normalizado L2 (ou null em falha)
  RT->>PG: SELECT ... WHERE health_profile_id=$1 AND embedding IS NOT NULL ORDER BY embedding <=> $2 LIMIT k
  PG-->>RT: k candidatos do diário (HNSW cosine)
  RT->>RT: scoreCandidates (estruturado 1.0 + lexical 0.8 + vetor 0.9 + recência 0.15, limiar 0.3) -> topK 8, maxChars 3500
  CH->>GM: prompt de resposta Flash (memória + bloco T3.5 + evidência opcional + bloco de segurança)
  GM-->>CH: resposta
  CH->>DB: PatientHealthChatMessage.create + prune (CHAT_STORED_MESSAGES_MAX=100)
```

**O que de fato é um "RAG" aqui (e o que não é):**
- **Sim, existe recuperação aumentada por geração, mas só no chat clínico do profissional (Ester) e num sentido restrito.** `history-retrieval-query.ts` recupera histórico antigo do paciente que não cabe nas janelas fixas do prompt e o injeta como camada `T3.5_retrieval` somente quando `shouldRetrieveHistory()` detecta intenção de recuperação (ano/período explícito, palavra de tendência, palavra de histórico ou palavra de domínio). O chat do paciente (`health-chat.ts`) **não** chama essa recuperação — ele usa um despejo de memória rotativo (`ClinicalSummary`, `HealthJournalEntry`, check-ins, baseline).
- **Modelo de embedding:** `gemini-embedding-001` via REST `batchEmbedContents`, `outputDimensionality=512` (Matryoshka), task types `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY`, normalizado L2 em código (`src/lib/clinical-chat/embeddings.ts`). Lotes de 32, timeout de 12s, retorna `null` em erro (degradação graciosa).
- **Onde ficam os embeddings:** coluna PostgreSQL `vector(512)` `HealthJournalEntry.embedding` (Prisma `Unsupported("vector(512)")`) com índice HNSW **cosine** (`vector_cosine_ops`), criado pela migration `20261118200000_journal_entry_embedding` (exige `CREATE EXTENSION vector`). Existe também um leitor de embeddings de consulta em `ClinicalSummary.structured.embedding`, mas **nada grava nele** — esse caminho está dormente.
- **Como é a busca:** `topK` padrão 8 (limitado a 1..20), `scanLimit` 120 (limitado a 20..400) por onda, `maxChars` 3500 (limitado a 500..8000), limiar de score 0.3. `scoreCandidates` combina match de domínio estruturado (peso 1.0), cobertura lexical de tokens (0.8), similaridade cosseno vetorial (0.9) e desempate por recência (0.15, meia-vida 180 dias). Filtros: `healthProfileId` (escopo do paciente) + janela de data (`sinceMonths`) nas ondas SQL/Prisma; a consulta vetorial tem escopo por `health_profile_id` (o filtro por paciente **é** aplicado) e não tem piso de data.
- **Lacuna crítica:** a coluna vetorial só é populada pelo script manual `scripts/backfill-journal-embeddings.ts` (`npm run backfill:journal-embeddings`). Não existe nenhuma chamada a `embedDocuments` no caminho da requisição (`src/app/**` tem zero ocorrências de embeddings; a action de criação do diário não gera embedding). Até o backfill rodar, a onda vetorial retorna nada e a recuperação é só estruturada + lexical.

## 3. Tabela de stack

| Camada | Tecnologia | Por quê (conforme implementado) |
|---|---|---|
| Framework | Next.js 16.2 (App Router), React 19.2, TypeScript 5 | Server Actions + route handlers mantêm a lógica clínica e as chaves de API no servidor; `maxDuration` por rota até 300 s. |
| LLM primário | Google Gemini via `@google/generative-ai` 0.24 (v1beta): `gemini-3.8-flash` (avançado) e `gemini-3.5-flash-lite` (rápido) | Provedor único para texto, áudio/PDF/imagem multimodal e embeddings; IDs de modelo centralizados em `src/lib/gemini.ts`, IDs depreciados rejeitados. |
| LLM fallback | DeepSeek `deepseek-v4-flash` (compatível com OpenAI) | Fallback só-texto quando o Gemini falha (fase 2 da evolução estruturada, revisão, refine do health manager); sem áudio nativo. |
| STT opcional | Deepgram `nova-2` ou OpenAI `whisper-1` (diarização), desligado por padrão | Separação acústica de falantes (`SPEAKER_xx`) reduz erros de "orientação do médico atribuída ao paciente"; o código ainda mapeia falantes para papéis por heurística linguística. |
| Embeddings / vetor | `gemini-embedding-001` (512 dims, normalizado L2) + pgvector `vector(512)` + índice HNSW cosine | Sem novo segredo/provedor (usa `GEMINI_API_KEY`), vetores 6× menores que os 3072 nativos; a recuperação degrada para lexical quando indisponível. |
| Evidências | PubMed E-utilities (esearch+esummary), Perplexity Sonar (`sonar`), Consensus `/v1/quick_search` (opcional) | Fontes externas reais com citações (`[1]..[n]`), cache de 7 dias em memória; modo via `CLINICAL_CHAT_EVIDENCE_PROVIDER` (padrão `both`; `.env` define `hybrid`). |
| Orquestração | Classificadores regex sem LLM `R0/R1/R2` (`pro-risk.ts`, `orchestrator-risk.ts`), seleção de rota de modelo, orçamento de tokens | Roteamento determinístico de custo/risco antes de qualquer chamada de LLM; padrões de emergência curto-circuitam para respostas fixas. |
| Guardrails | `CLINICAL_STRICT_EXTRACTION_POLICY`, auditoria de grounding `clinical-harness.ts`, schemas Zod, `sanitizeText` (DOMPurify), detector determinístico de red flags + comparação de relatório | Regras em prompt mais checagens determinísticas pós-LLM; decisões de segurança clínica nunca dependem da temperatura do modelo. |
| Persistência | PostgreSQL via Prisma 6 (pooler Supabase), Supabase Storage bucket privado `patient-exams` (URLs assinadas) | Fonte única de verdade para dados clínicos; o storage devolve URLs assinadas de curta duração (LGPD art. 46). |
| Cache / limites | Redis Upstash / Vercel KV (`@upstash/ratelimit`), fallback em memória | Rate limits distribuídos, orçamento diário de tokens, cache "semântico" por trigramas para FAQ de produto. |
| Auth / multi-tenant | Supabase Auth; filtro de tenant `Patient.userId` + escopo de perfil Intra User (ADMIN/MEMBER) | Toda consulta escopada por `userId`; perfil ativo ausente é fail-closed (`EMPTY_PATIENT_SCOPE`). |
| Observabilidade | `logger` estruturado (eventos `ai_usage`), Sentry | Uso de tokens e modelo efetivamente usado são logados; sem PII nos payloads. |

## 4. Design decisions & trade-offs

1. **Roteamento Gemini em duas faixas com fallback DeepSeek por texto em vez de um único modelo "top".** `GEMINI_FAST_MODEL` cuida de transcrição, revisão e intake B2C; `GEMINI_MODEL` cuida do rascunho clínico estruturado e das respostas do chat. *Por quê:* áudio e contexto longo têm o maior custo por requisição; o pipeline em 2 fases (Flash transcreve → estruturação só-texto) alinha com a regra do orquestrador "sem áudio cru na rota avançada" (`assertNoRawAudioOnAdvancedRoute`). *Trade-off:* a rota "avançada" não é mais um modelo classe Pro — desde a migração de dez/2026, `GEMINI_MODEL` é `gemini-3.8-flash` — e o DeepSeek só atende partes de texto, então o fallback multimodal fica na cadeia de modelos Gemini.

2. **Segurança clínica determinística primeiro (zero-LLM), em camadas sobre a política de prompt.** Classificação de risco (`R0/R1/R2`), detecção de red flags, comparação relatório-vs-baseline, pesos de fonte e auditoria de grounding são funções puras testadas sem LLM; o prompt apenas instrui o modelo a respeitá-las. *Por quê:* uma regra que impede classificar errado um sintoma não pode depender da temperatura do modelo; é auditável e barata. *Trade-off:* os dois sistemas de segurança podem divergir (ver §6: `PRO_EMERGENCY_HINT` é prefixado à instrução do sistema enquanto `routeFor("R2")` diz `zero_llm`, mas o chat ainda chama o Flash), e listas de regex têm limite de recall por design (documentado em `HIERARQUIA-FONTE-E-RED-FLAG.md`).

3. **Prompt único com âncora de transcrição literal, com fallback para 2 fases em áudio longo/falho.** Para áudio curto, o modelo é instruído a preencher primeiro `transcricaoLiteral` (literal) e só então os campos estruturados a partir dela — o servidor usa esse texto literal como fonte de grounding das checagens determinísticas. *Por quê:* uma chamada é mais rápida e mantém o contexto do áudio; a âncora dá ao harness uma fonte real para auditar. *Trade-off:* uma resposta JSON grande com `maxOutputTokens` 12.288 pode truncar; o código trata isso reexecutando via pipeline de 2 fases (troca uma transcrição extra por robustez).

4. **Recuperação híbrida (estruturada + lexical + pgvector) com degradação graciosa, em vez de armazenamento só vetorial.** Filtros JSONB de domínio e cobertura lexical de tokens funcionam sem custo extra; o pgvector é aditivo e opcional. *Por quê:* perguntas de tipo de medida ("água, Bristol, sono") são melhor respondidas por filtros estruturados, e o lexical resolve sintomas simples sem embeddings; o sistema continua funcionando se a extensão `vector` ou a chave estiverem indisponíveis. *Trade-off:* o sinal semântico vale tanto quanto o backfill (hoje manual), e a consulta vetorial ignora a janela de datas (sem filtro `since`) para alcançar entradas antigas — então recência é só um peso de score.

5. **Perfil de custo "oráculo": rate limit por requisição de fábrica, orçamento de tokens soft por padrão.** `enforceAiBillingRateLimit` limita 15/min e 60/h por usuário e IP; `checkAiTokenBudget` aplica limites diários por plano (Básico 80k, Profissional 250k, Premium 800k tokens) via Redis, mas só bloqueia quando `AI_TOKEN_BUDGET_HARD=1`. *Por quê:* limites de requisição protegem contra abuso em rajada; orçamentos de token primeiro são observáveis e depois aplicáveis sem quebrar usuários. *Trade-off:* sem Redis o orçamento é fail-open (`allowed: true`), então em produção o risco é um aumento silencioso de custo, não uma indisponibilidade.

## 5. Limitações conhecidas & próximos passos

**Lista honesta do que falta ou está mais fraco do que se espera:**

- **Sem RAG no chat do paciente / sem RAG unificado.** `history-retrieval-query.ts` só está ligado ao chat do profissional (`run-clinical-chat.ts`); a resposta do paciente usa janelas fixas (últimos 3–5 summaries, 20 entradas de diário, 14 check-ins). Não há chunking por documento, reranker nem citação dos trechos recuperados além do bloco `T3.5`.
- **Embeddings não são gravados no caminho da requisição.** A criação do diário e o intake nunca chamam `embedDocuments`; só `scripts/backfill-journal-embeddings.ts` popula `HealthJournalEntry.embedding`. `ClinicalSummary.structured.embedding` é lido mas nunca escrito. Até o backfill ser agendado (cron/fila), a onda vetorial é peso morto.
- **Sem API Cochrane, sem "crivo de evidências" sistemático.** A stack de evidências é PubMed E-utilities + Perplexity Sonar + Consensus opcional; o "crivo" é a política de extração estrita em prompt + anonimização das queries + pesos de fonte, não um pipeline de triagem separado. A prevalência de fontes fracas é mitigada só por filtros de publication-type do PubMed e pela ordenação de `source-weights.ts`.
- **Consensus não está configurado** (`.env` tem `# CONSENSUS_API_KEY=`) e o padrão de `CLINICAL_CHAT_EVIDENCE_PROVIDER` é `both`; o `.env` define `hybrid`, que habilita o PubMed gratuito. Cota: 40 buscas de evidência/mês no chat profissional; no B2C há 40/mês por perfil fixo em código.
- **O caminho de emergência R2 não é de fato zero-LLM no chat.** `classifyProOrchestratorRisk` devolve `route: "zero_llm"` para intenção de emergência, mas `run-clinical-chat.ts` converte `zero_llm` → `Modelo_Economico` e ainda chama o Flash (apenas prefixando `PRO_EMERGENCY_HINT`). Os pacotes de emergência B2C são respostas fixas.
- **A transcrição em 2 fases só é usada para áudio longo ou fallback.** Consultas curtas são uma única chamada multimodal; a falha do modelo só cai nas 2 fases em sobrecarga/timeout/JSON inválido/sem transcrição.
- **Limites de tamanho de áudio diferem por superfície e são aplicados em lugares diferentes.** A rota de evolução profissional (`/api/evolution`) aplica teto de 40 MB (`evolution-hybrid.ts`) e `maxDuration` de 300 s, mas o limite de áudio por plano (`maxAudioMinutes` 2/3/6 em `plan-limits.ts`) só é aplicado nas rotas profissionais de áudio que chamam `maxAudioSecondsFromLimit` (`clinical-chat`, `finance-agent`, `office-finance/extract`); a geração da evolução depende do `audioDurationSec` enviado pela UI (usado no limiar de 180 s / 4 MB do modo assíncrono) e de `saveEvolution` para `maxEvolutions`. O intake B2C permite até 40 min / 25 MB com transcrição janelada.
- **Guardrails são prompt + heurísticas determinísticas, não classificadores.** A auditoria de grounding colapsa expansões de siglas sem lastro e sinaliza termos, mas não bloqueia o salvamento; os avisos são devolvidos ao usuário. A detecção de red flags é uma lista curada de regex (escopo adulto, musculoesquelético/pós-operatório).
- **Fallbacks de rate limit/orçamento são fail-open sem Redis** no Node (`checkAiTokenBudget` retorna allowed), enquanto o rate limit de borda é fail-closed só para auth/IA em produção. Rate limits em memória são por instância.
- **Depreciações de modelo são um alvo móvel.** O código rejeita IDs Gemini depreciados conhecidos e loga `modelVersion`, mas os nomes de modelo deste documento refletem os padrões do código (`gemini-3.8-flash` / `gemini-3.5-flash-lite`) na migração de dez/2026.

**Próximos passos (candidatos, por ordem de impacto):**
1. Gerar embedding de `HealthJournalEntry` na criação (ou enfileirar) e agendar o backfill; fazer o mesmo para `ClinicalSummary` se uma recuperação semântica de consultas for desejada.
2. Ligar a recuperação ao chat do paciente (ou documentar explicitamente que é só do profissional) e adicionar filtro de data na onda SQL vetorial para igualar às ondas estruturada/lexical.
3. Decidir e aplicar o contrato de emergência R2 (resposta fixa, sem LLM) ou remover `zero_llm` da rota do chat profissional.
4. Adicionar uma suíte de avaliação (casos-ouro por fluxo: grounding, red flags, citações de evidência) para medir regressões quando modelos/prompts mudam.
5. Tornar o orçamento de tokens hard por padrão por plano (ou ao menos em produção) e adicionar alarmes de falha do Redis no caminho do orçamento.
6. Expor modelo/uso por requisição na UI ou no dashboard admin (a telemetria existe só em logs).

---

*Este documento reflete o estado do repositório no momento da escrita. A fonte de verdade é o código; se este documento e o código divergirem, o código prevalece.*
