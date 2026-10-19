# Orquestrador de IA — economia de tokens (AI.Evolui)

Protocolo genérico de “risco → cache → modelo → laudo” **adaptado à realidade do produto**: duas superfícies (profissional B2B + paciente B2C), stack Gemini Flash/Pro + DeepSeek + evidência opcional, rate limit por **request** (não por token), e ativos de reuso que já existem no código.

Documento irmão: [`AI-BILLING-RATE-LIMIT.md`](./AI-BILLING-RATE-LIMIT.md) (teto anti-abuso).  
Skill B2C: `.cursor/skills/paciente-mapa-saude-assessor/SKILL.md`.

---

## 1. Diagnóstico: onde o dinheiro some hoje

O billing atual corta **chamadas** (`AI_RATE_LIMIT_PER_MINUTE` / `_HOUR`). Uma única chamada cara (áudio longo no Pro, memória inteira + Flash + DeepSeek + evidência) conta como **1 hit** e ainda assim estoura fatura.

### 1.1 Superfície profissional (B2B) — maiores consumidores

| Fluxo | Arquivos / rotas | Modelo hoje | Problema de custo |
|-------|------------------|-------------|-------------------|
| Nova Evolução (áudio ≤6 min) | `generateEvolution`, `/api/evolution` | Pro multimodal; 2 fases Flash→estrutura em áudio longo | Áudio no Pro é o pior custo/token; já há padrão correto em `evolution-llm-fallback` |
| Ester (chat clínico) | `run-clinical-chat`, analyze + evidência + Pro | Flash (análise) + Pro (resposta) + PubMed/Perplexity | Contexto multi-paciente + evidência sob demanda |
| Documentos clínicos | `generated-documents`, `clinical-documents-generate` | Pro (geração); Flash (revisão leve) | Templates do usuário já reduzem invenção — devem ser injetados, não regenerados |
| Métricas visuais | `/api/metrics/generate` | Pro | Poucas chamadas, mas prompt pesado |
| Agenda / yield / financeiro | `scheduling-ai-extract`, finance agent | Flash / DeepSeek | Bom alvo de **Risco 0 + léxico** (já parcialmente feito) |

### 1.2 Superfície paciente (B2C) — desperdício estrutural

| Fluxo | Arquivos | Modelo hoje | Problema de custo |
|-------|----------|-------------|-------------------|
| Intake | `processHealthIntake` | Flash 1× | Aceitável; deve continuar econômico |
| Gerenciador | `runPatientHealthManager` | **Flash + DeepSeek sempre** | Dupla chamada + memória cheia a cada turno |
| Chat assessor | `runPatientHealthChat` | Manager (2 LLM) + analyze (Flash) + evidência opcional + Flash redação | **Até 4+ chamadas LLM** por mensagem simples (“qual meu próximo horário?”) |

### 1.3 O que já economiza (não reinventar)

| Ativo | Onde | Efeito |
|-------|------|--------|
| Léxico de agenda | `scheduling-command-terms.ts` | Classifica verbo **sem LLM**; corrige alucinação de create/cancel |
| Triggers agenda/financeiro no chat | `agenda-finance-chat-triggers` | Só carrega contexto caro quando o profissional pede |
| Taxonomia clínica | `clinical-taxonomy.ts` (`UMBRELLA_TERMS`) | Agrupa diagnósticos em código; estatísticas sem re-gerar termos |
| Templates de documento | `UserDocumentTemplate` | Reaproveita formato do profissional |
| Pipeline 2 fases evolução | `generateEvolutionResponseViaTwoPhase` | Flash ouve; Pro/DeepSeek só no texto |
| Cota evidência B2C | 40 buscas/mês/perfil | Evita Perplexity/PubMed em loop |
| Rate limit Edge fail-closed | `edge-ratelimit.ts` | Protege estouro de **requests**, não de tokens |

---

## 2. Princípio do Orquestrador (AI.Evolui)

> **Não é o chatbot.** É a camada que decide *se* chama LLM, *qual* modelo, *quanto* contexto enviar, e *se* reaproveita texto/termo já validado.

Função: proteger margem e qualidade clínica. Resposta ao usuário só depois do roteamento.

```
Entrada (texto | transcrição)
  → 1. Classificar risco + intenção (pro | paciente)
  → 2. Camada zero-LLM (léxico / taxonomia / templates / FAQ cache)
  → 3. Cache semântico só em Risco 0 (sim > 0.90)
  → 4. Escolher rota de modelo + orçamento de contexto
  → 5. Se documento/laudo/evolução: extrair → validar → redigir (nunca 1 shot caro)
  → 6. (Futuro) registrar AiUsageEvent (tokens reais)
```

---

## 3. Classificação de risco (adaptada)

Não usar “Administrativa vs Clínica” genérico. Usar **intenção de produto**:

| Risco | Intenção | Exemplos AI.Evolui | LLM? |
|-------|----------|--------------------|------|
| **R0** | Operacional / FAQ / formatação | “desmarca amanhã 15h”, “qual meu retorno?”, “como remarcar na vitrine?”, “gere recibo com estes dados já extraídos” | Preferir **zero LLM** ou `Modelo_Economico` |
| **R1** | Clínico / evidência / raciocínio | Evolução, laudo, sintomas + cruzamento de memória, Ester com literatura, panorama clínico B2C | `Modelo_Economico` (extrair) → `Modelo_Avancado` (redigir) |
| **R2** | Emergência / urgência | Dor intensa súbita, falta de ar, sangramento | Resposta de protocolo fixa (pronto-socorro) **sem** vitrine/evidência; opcional Flash curto |

**Regra B2C:** perguntas de agenda/vitrine/tarefa (“quando é meu próximo exame?”) = **R0**, mesmo que a memória tenha conteúdo clínico. Não acionar DeepSeek nem evidência.

**Regra B2B:** comando de agenda com léxico resolvido = **R0**; só chama Flash para slots/nomes ambíguos.

---

## 4. Camada zero-LLM — economia autêntica

Cache semântico sozinho **não** basta. A economia verdadeira no Evolui vem de **não gerar** o que já temos estruturado.

### 4.1 Bancos de termos reutilizáveis

| Banco | Consumidor | Reuso |
|-------|------------|-------|
| `scheduling-command-terms` + plan reconciler | Agenda pro, yield voz | Verbo/ação sem token |
| `UMBRELLA_TERMS` / clinical taxonomy | Perfil clínico, recomendações Ester | Mesmo guarda-chuva em stats e match de artigos |
| `UserDocumentTemplate` | Docs IA | Estrutura do profissional; LLM só preenche campos |
| `ClinicalSummary.structured` + `HealthTask` | Assessor B2C | Responder FAQ de tarefa/retorno com **leitura Prisma**, não Flash+DeepSeek |
| `Patient.clinicalCaseHighlights` / action items | Ester / ficha | Contexto compacto já destilado — preferir ao dump de evoluções |
| FAQ canônico B2C (a criar) | Chat paciente | Respostas estáveis: LGPD, “não substitui consulta”, como usar o mapa |

### 4.2 Compactação de contexto (anti-desperdício)

Hoje `buildMemoryPack` / `buildHealthContextBlock` reenviam até 12 resumos + tarefas + panorama a **cada** mensagem.

Orçamento alvo por turno:

| Bloco | R0 | R1 |
|-------|----|----|
| Panorama / highlights | 1 parágrafo | 1–2 |
| Últimas consultas | 0–1 | 2–3 (não 12) |
| Tarefas | só as citadas / próximas | pendentes top 5 |
| Vitrine completa | **não** | só se pedir profissional / match |
| Histórico chat | 4 msgs | 8–16 |

**Delta:** se o turno não menciona exame/histórico, não anexar OCR bruto.

---

## 5. Cache semântico (só Risco 0)

Ferramenta lógica: `search_semantic_cache`.

| Item | Decisão AI.Evolui |
|------|-------------------|
| Threshold | similaridade **> 0.90** |
| Escopo | FAQ operacional, dúvidas de produto, frases de agenda normalizadas — **nunca** laudo/evolução/sintoma personalizado |
| Chave | `surface:pro\|patient` + `intent` + embedding da pergunta **normalizada** (sem PII: sem nome/CPF/telefone) |
| Store | Redis KV já usado no rate limit (`KV_REST_API_*`) — lista curta por intent + score cosseno |
| TTL | 7–30 dias FAQ produto; agenda resolvida **não** cachear resposta com data/hora (só classificação de verbo) |
| LGPD | Não cachear texto clínico do paciente; no máximo intent + resposta genérica |

Se hit: retornar resposta salva, **sem** Gemini/DeepSeek/Perplexity.

---

## 6. Rotas de modelo (nomes do protocolo → stack real)

| Rota protocolo | Implementação | Usar para |
|----------------|---------------|-----------|
| `Modelo_Economico` | `getGeminiFastModel` (gemini-2.5-flash) e/ou DeepSeek `deepseek-v4-flash` | Extração, classificação, OCR/transcrição, formatação, triage R0, refine barato |
| `Modelo_Avancado` | `getGeminiModel` (gemini-2.5-pro) | Redação clínica final, evolução estruturada, docs com julgamento, Ester quando há raciocínio |
| `Evidencia_Externa` | PubMed / Perplexity | Só se analyze disser `needsLiterature` **e** cota ok **e** R1 |

### 6.1 Política por fluxo (alvo)

| Fluxo | Hoje | Alvo orquestrado |
|-------|------|------------------|
| Agenda intake | Flash (+ léxico) | R0: léxico → Flash só se ambíguo |
| Finance agent | DeepSeek | Manter econômico; zero Pro |
| Evolução áudio curto | Pro multimodal | Preferir 2 fases: Flash áudio → Pro/DeepSeek JSON |
| Evolução áudio longo | 2 fases já | Manter; **nunca** Pro no áudio bruto |
| Documentos | Pro (+ template) | Extrair campos Flash → redigir Pro com template |
| Ester | analyze Flash + Pro + evidência | R0 operacional sem evidência; R1 com contexto compacto |
| B2C intake | Flash | Manter 1× econômico |
| B2C manager | Flash **e** DeepSeek | Flash obrigatório; DeepSeek **só** se urgência≠routine **ou** match vitrine incerto |
| B2C chat | 4+ LLM | R0: Prisma + FAQ/cache; R1: manager enxuto + 1 Flash redação; evidência só se pedirem ciência |

---

## 7. Síntese de laudos / documentos / evoluções (nunca 1 shot)

Alinha ao protocolo original e ao que já fazemos na evolução longa:

1. **Extrair** (`Modelo_Economico`): Queixa, História, Exame, Conduta / campos do template / tasks B2C.  
2. **Validar** (Zod + sanitize + regras de schema — sem LLM).  
3. **Redigir** (`Modelo_Avancado` ou Flash se texto leigo B2C): só com JSON validado + template/highlights.  
4. **Não** reenviar áudio/imagem na fase 3 se a fase 1 já produziu texto.

B2C intake: fase 1 = structured + tasks; fase 2 (opcional) = `translatedExplanation` leiga — mesma chamada Flash só se o JSON já vier completo e barato; separar quando o prompt engordar.

---

## 8. Regras anti-desperdício (checklist de implementação)

1. **Uma intenção, um pipeline.** Chat B2C R0 não chama `runPatientHealthManager` completo.  
2. **DeepSeek não é default** — é refine sob condição.  
3. **Vitrine sob demanda** — não listar 20 profissionais no prompt de “o que é meu remédio?”.  
4. **Evidência sob pedido ou analyze positivo** — nunca “por precaução”.  
5. **Reusar termos** — taxonomy / templates / structured summaries antes de pedir sinônimos ao LLM.  
6. **Medir tokens** — instrumentar `usageMetadata` (Gemini) / usage DeepSeek; rate limit por request continua, mas orçamento por `service` é o alvo (ver §13 de `SESSION-RECORDING-PLAN.md`).  
7. **Fail-closed** só em auth/IA billing Redis; cache miss = seguir pipeline, não 503.  
8. **Sem `NEXT_PUBLIC_` em chaves** LLM.

---

## 9. Mapa de serviços para telemetria (futuro `AiUsageEvent`)

| `service` | Surface | Modelo esperado |
|-----------|---------|-----------------|
| `evolution_transcribe` | pro | Flash |
| `evolution_structure` | pro | Pro / DeepSeek |
| `ester_analyze` | pro | Flash |
| `ester_reply` | pro | Pro |
| `ester_evidence` | pro | externo |
| `document_extract` | pro | Flash |
| `document_draft` | pro | Pro |
| `agenda_extract` | pro | Flash / zero |
| `finance_extract` | pro | DeepSeek |
| `b2c_intake` | patient | Flash |
| `b2c_manager` | patient | Flash (± DeepSeek) |
| `b2c_chat_reply` | patient | Flash |
| `b2c_evidence` | patient | externo |
| `semantic_cache_hit` | ambos | nenhum |

---

## 10. Fases de entrega (ordem que paga a conta)

### Fase A — vitórias sem embedding (entregue no B2C)

- Classificador R0/R1/R2 por regras: `src/lib/b2c/orchestrator-risk.ts`  
- B2C chat R0: `r0-operational-reply.ts` + `canonical-faq.ts` (Prisma / FAQ / vitrine leve)  
- Manager: DeepSeek condicional (`managerDraftNeedsDeepSeekRefine`); `includeCatalog` sob demanda  
- Memória compacta em `buildMemoryPack` / `buildHealthContextBlock` (top-N, sem OCR bruto)  
- Testes: `src/lib/b2c/orchestrator-risk.test.ts`

### Fase B — cache R0 + telemetria (entregue no B2C)

- Cache semântico R0: `src/lib/b2c/semantic-cache.ts` (trigramas, limiar 0.90; seed FAQ + Redis `b2c:semantic_cache:r0:v1` se `KV_*`/`UPSTASH_*`)  
- Telemetria: `src/lib/ai-usage.ts` → log `ai_usage` em intake / manager / chat / cache hit  
- DeepSeek com usage: `generateTextWithDeepSeekDetailed`  
- FAQ expandido + seeds: `canonical-faq.ts` (paciente + seeds pro)  
- Testes: `semantic-cache.test.ts` + validação Fase A `scripts/validate-b2c-orchestrator-phase-a.ts`

### Fase C — orquestrador único (entregue — MVP)

- Módulo `src/lib/ai-orchestrator/` (`pro-risk`, `model-route`, `pipeline`, `token-budget`, barrel `index.ts`)  
- Ester: `classifyProOrchestratorRisk` → R0 Flash / sem evidência; R1 Pro; FAQ via cache; metadata `orchestratorRisk`  
- Evolução 2 fases: guarda `assertNoRawAudioOnAdvancedRoute` no extract  
- Orçamento soft diário Redis: `AI_TOKEN_BUDGET_BASICO|PROFISSIONAL|PREMIUM` (defaults 80k/250k/800k); hard só com `AI_TOKEN_BUDGET_HARD=1`  
- Testes: `src/lib/ai-orchestrator/pro-risk.test.ts`

---

## 11. O que este protocolo **não** é

- Não autoriza “Gravar sessão” 30–60 min (legado em `SESSION-RECORDING-PLAN.md`).  
- Não coloca Pro no áudio bruto.  
- Não cacheia PHI clínico.  
- Não substitui rate limit de billing — **complementa** com economia por desenho de pipeline.

---

## 12. Resumo executivo

| Ideia genérica | Realidade AI.Evolui |
|----------------|---------------------|
| Cache semântico | Só R0 + Redis; PHI fora |
| Modelo econômico / avançado | Flash/DeepSeek vs Pro (`gemini.ts`) |
| Laudo em 2 fases | Igual evolução 2 fases + docs com template |
| Economia verdadeira | Zero-LLM (léxico, taxonomy, Prisma, templates) + menos contexto + DeepSeek condicional + menos LLM por turno B2C |

A métrica de sucesso não é “ter um orquestrador”. É: **tokens médios por mensagem B2C e por evolução B2B caindo**, com qualidade clínica estável e sem piorar LGPD.
