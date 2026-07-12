---
name: clinical-chat-recommendations
description: >-
  Zona de Indicações (estilo Vera Health Descobrir): artigos proativos para o
  profissional com base no Perfil Clínico (Estatísticas) e nas últimas 5
  conversas na Ester, via PubMed/Perplexity híbrido. Usar ao editar
  src/lib/clinical-chat/run-clinical-recommendations.ts,
  src/app/api/clinical-chat/recommendations/route.ts,
  ClinicalRecommendationsPanel ou constantes RECOMMENDATIONS_*.
  Gatilhos: indicações, recommendations, descobrir artigos, perfil clínico chat,
  artigos proativos Ester, auditar indicações, correlacionar artigos perfil clínico.
---

# Indicações proativas — Ester (chat clínico)

## Auditoria / correlação com casos atendidos

Para auditar e tornar as Indicações correlacionadas ao Perfil Clínico do user,
use o prompt completo em [`AUDIT-PROMPT.md`](./AUDIT-PROMPT.md) (copiar o bloco
para o agente da Ester/Indicações).

## Objetivo

Inspirado no fluxo **Descobrir** do [Vera Health](https://www.verahealth.ai/pt/home): sugerir artigos **sem o profissional pedir**, cruzando:

1. **Perfil clínico** — top 5 tags guarda-chuva (`getClinicalProfileSnapshot`, mesma lógica de Estatísticas → Perfil Clínico)
2. **Últimas 5 sessões** de chat (`PatientChatSession` por `updatedAt desc`) — trechos anonimizados das perguntas do profissional

## Pipeline

```
[Cron diário] GET /api/cron/clinical-recommendations (05:00 UTC, Bearer CRON_SECRET)
  -> runDailyClinicalRecommendations
  -> usuários Premium/influencer com Perfil Clínico (top tags)
  -> runClinicalRecommendations(source=daily_cron)
  -> PubMed + Perplexity → cache durable (clinical_recommendations_cache)

[UI] botão Indicações
  -> GET /api/clinical-chat/recommendations
  -> lê cache durable (hit diário) ou gera on-demand
  -> ?refresh=true força nova busca (rate limit 6/h)
```

## Constantes (`constants.ts`)

| Constante | Valor |
|-----------|-------|
| `RECOMMENDATIONS_RECENT_SESSIONS` | 5 |
| `RECOMMENDATIONS_MAX_USER_SNIPPETS` | 12 |
| `RECOMMENDATIONS_MAX_QUERIES` | 3 |
| `RECOMMENDATIONS_MAX_ARTICLES` | 8 |
| `RECOMMENDATIONS_CACHE_TTL_MS` | 12 h (on-demand) |
| `RECOMMENDATIONS_DAILY_CACHE_TTL_MS` | 30 h (cron) |
| `RECOMMENDATIONS_DAILY_MIN_REFRESH_MS` | 20 h (skip se fingerprint igual) |
| `RECOMMENDATIONS_DAILY_BATCH_SIZE` | 40 |
| `RECOMMENDATIONS_DAILY_CONCURRENCY` | 2 |

## Ligação Perfil Clínico → Indicações

1. `getClinicalProfileSnapshot` (mesma agregação de Estatísticas via `aggregateClinicalProfile`)
2. `clinicalProfileFingerprint` — invalida cache quando top tags / foco mudam
3. Cron diário regenera só se fingerprint mudou ou cache > 20 h
4. Queries LLM com `prioritizeProfile` + fallback EN por tag + cobertura do top perfil
5. `matchRecommendationTopic` — `matchedTopic` pelo **título/snippet** (sinônimos PT→EN), não por índice da query

### Critério de matching

- Título/snippet mandam; query só desempatam com peso baixo.
- Exige score mínimo no artigo (não rotula genéricos).
- Hit de cache **reaplica** matching ao servir (corrige rótulos antigos sem gastar API).

## Cota e custo

- **Não** consome a cota mensal de 40 buscas do chat por mensagem (`evidence-quota.ts`).
- Refresh manual limitado: `CLINICAL_RECOMMENDATIONS_RATE_LIMIT` (6/h por email).
- Cron limita batch/concurrency para proteger PubMed/Perplexity.

## Privacidade

- Snippets de chat: `sanitizeText` + remoção de nomes próprios, CPF, telefone.
- Perguntas só administrativas (agenda/financeiro curtas) são filtradas.
- Queries de literatura sempre em inglês acadêmico, sem identificadores.
- Tabela `clinical_recommendations_cache`: RLS deny PostgREST (só Prisma).

## UI

| Superfície | Componente |
|------------|------------|
| Desktop | `ClinicalRecommendationsTrigger` variant `floating` — canto superior direito |
| Mobile (thread) | `ClinicalRecommendationsTrigger` variant `header` — ao lado do botão pacientes |
| Painel | `ClinicalRecommendationsPanel` — modal sheet com cards |

Prefetch: cron diário + leitura do cache ao abrir Indicações.

## Ficheiros

```
src/lib/clinical-chat/
  clinical-profile-snapshot.ts
  clinical-profile-fingerprint.ts
  recent-chat-signals.ts
  generate-recommendation-queries.ts
  match-recommendation-topic.ts     # matchedTopic ↔ perfil (PT/EN)
  recommendations-cache.ts          # memória L1 + Prisma durable
  run-clinical-recommendations.ts
  run-daily-clinical-recommendations.ts

src/app/api/clinical-chat/recommendations/route.ts
src/app/api/cron/clinical-recommendations/route.ts
src/components/dashboard/clinical-chat/ClinicalRecommendationsPanel.tsx
src/components/dashboard/clinical-chat/ClinicalRecommendationsTrigger.tsx
```

## Checklist ao alterar

1. Novas fontes de sinal → snapshot + prompt em `generate-recommendation-queries.ts`
2. Limites → `constants.ts` + tabela nesta skill
3. Cota/custo → manter separado do chat reativo; documentar aqui
4. UI Vera-like → cards com fonte (PubMed/Perplexity), snippet e link externo
5. Cron → `vercel.json` + `CRON_SECRET`; fingerprint deve invalidar quando Perfil Clínico mudar
6. Matching → `match-recommendation-topic.ts` + testes; sinônimos EN para novas tags guarda-chuva

## Relacionado

- [clinical-chat-patient-context](../clinical-chat-patient-context/SKILL.md) — chat reativo por paciente
- [clinical-profile-stats](../clinical-profile-stats/SKILL.md) — origem do perfil clínico (tags / guarda-chuva)
- Estatísticas → `getClinicalStats` / `ClinicalInsights` — UI do perfil clínico
