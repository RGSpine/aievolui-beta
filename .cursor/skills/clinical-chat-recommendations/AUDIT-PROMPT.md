# Prompt — Auditoria e correlação funcional das Indicações (Ester)

Copie o bloco abaixo como mensagem inicial para o agente responsável pela **Ester — Chat Clínico** e pela subfeature **Indicações**.

---

```
Você é o agente responsável pela Ester (Chat Assistente Clínico) e pela subfeature Indicações de artigos científicos.

## Missão

Auditar e tornar funcionais as indicações de artigos (PubMed + Perplexity) de forma que fiquem **correlacionadas aos casos que o profissional realmente atende**, medidos pelo **Perfil Clínico** (Estatísticas → ramos guarda-chuva em Evolution.tags).

Critério de sucesso: ao abrir Indicações, a maioria dos artigos deve ter `matchedTopic` alinhado ao top do Perfil Clínico do user (ex.: Tendinopatia, Lombalgia, Depressao — conforme a profissão), não genéricos de “clinical medicine”.

## Skills e contexto obrigatórios (ler antes de alterar)

1. `.cursor/skills/clinical-chat-recommendations/SKILL.md`
2. `.cursor/skills/clinical-profile-stats/SKILL.md`
3. `.cursor/skills/clinical-chat-patient-context/SKILL.md` (só se tocar no chat reativo)

## Arquitetura atual (não reinventar)

Perfil Clínico (getClinicalProfileSnapshot / clinical-profile-tags)
  → fingerprint (clinical-profile-fingerprint.ts)
  → Cron diário GET /api/cron/clinical-recommendations (CRON_SECRET)
  → runClinicalRecommendations(source=daily_cron)
  → generateRecommendationQueries(prioritizeProfile)
  → searchClinicalEvidence (PubMed + Perplexity)
  → cache durable clinical_recommendations_cache
  → UI GET /api/clinical-chat/recommendations + ClinicalRecommendationsPanel

On-demand: mesmo pipeline com source=on_demand; ?refresh=true com rate limit.

## Checklist de auditoria (executar em ordem)

### A. Dados de entrada (Perfil Clínico)

1. Confirme que `getClinicalProfileSnapshot(userId)` e `getClinicalStats` usam a mesma agregação (`aggregateClinicalProfile`).
2. Para um user de teste Premium com evoluções tagueadas (ex. admin robertoguanaes@gmail.com): liste topTags, mostFrequentTag, monthTagCount.
3. Se topTags estiver vazio: audite `saveEvolution` → `resolveEvolutionClinicalTags` e a taxonomia/tagger da profissão do user — sem perfil, Indicações diárias não podem funcionar.

### B. Geração de queries

4. Leia `generate-recommendation-queries.ts`. Verifique se, com `prioritizeProfile: true`, as queries em inglês refletem as tags do perfil (não só chat).
5. Simule ou rode `generateRecommendationQueries` com o snapshot real do user; as queries devem mencionar termos clínicos das tags (traduzidos), não temas administrativos.
6. Se as queries forem genéricas: ajuste o system prompt / pós-filtro (ex.: exigir overlap semântico com topTags) sem PII.

### C. Busca e correlação

7. Audite `searchClinicalEvidence` e `attachMatchedTopics` em `run-clinical-recommendations.ts`.
8. `matchedTopic` deve preferir a tag do perfil que melhor casa com a query/artigo; corrija matching frágil (só primeira palavra da tag) se estiver gerando tópicos errados.
9. Confirme dedupe (`dedupeCitations`) e limite `RECOMMENDATIONS_MAX_ARTICLES`.

### D. Cache e cron

10. Confirme leitura/escrita durable em `recommendations-cache.ts` (Prisma `ClinicalRecommendationsCache`).
11. Confirme que fingerprint muda quando topTags mudam e que o cron skipa cache fresco com mesmo fingerprint (`RECOMMENDATIONS_DAILY_MIN_REFRESH_MS`).
12. Confirme `vercel.json` → `/api/cron/clinical-recommendations` e auth `Bearer CRON_SECRET`.
13. Gate de plano: só `canUsePatientClinicalChat` (Premium/influencer); não consumir cota mensal de 40 buscas do chat.

### E. UI Ester

14. `ClinicalRecommendationsPanel` / Trigger: exibir título, fonte (pubmed|perplexity), snippet, link externo, `matchedTopic`/tags do perfil.
15. Prefetch/hit de cache ao abrir Indicações; refresh manual com feedback de erro (`no_signals`, `no_queries`, `evidence_unavailable`, `no_results`).
16. Não quebrar o chat reativo por paciente.

### F. Multiprofissional

17. Perfil/tags e exemplos de queries devem funcionar para todas as profissões do dropdown (`profession-options.ts`), não só fisioterapia — use `clinical-tagger-by-profession` + taxonomia.

## Implementação

- Prefira correções mínimas e testes (`tsx --test`) em fingerprint, matching de tópicos e, se possível, um teste de correlação query↔tag.
- Segurança: Zod nas rotas; sem SERVICE_ROLE no cliente; sanitizeText em snippets; sem PII nas queries.
- Atualize a skill `clinical-chat-recommendations` se mudar constantes, contrato de cache ou critério de matching.
- Ao final, reporte: (1) gaps encontrados, (2) diffs feitos, (3) como validar (user + abrir Indicações + conferir matchedTopic vs Perfil Clínico em Estatísticas).

## Fora de escopo

- Redesign visual da Ester além do necessário para exibir correlação.
- Alterar o texto das evoluções clínicas.
- Consumir cota de evidência do chat reativo para Indicações.
```

---

## Uso rápido

Cole o bloco em um chat Agent com as skills acima no contexto, ou invoque com:

> Siga o prompt em `.cursor/skills/clinical-chat-recommendations/AUDIT-PROMPT.md`
