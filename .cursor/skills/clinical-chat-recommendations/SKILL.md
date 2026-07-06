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
  artigos proativos Ester.
---

# Indicações proativas — Ester (chat clínico)

## Objetivo

Inspirado no fluxo **Descobrir** do [Vera Health](https://www.verahealth.ai/pt/home): sugerir artigos **sem o profissional pedir**, cruzando:

1. **Perfil clínico** — top 5 tags guarda-chuva (`getClinicalProfileSnapshot`, mesma lógica de Estatísticas → Perfil Clínico)
2. **Últimas 5 sessões** de chat (`PatientChatSession` por `updatedAt desc`) — trechos anonimizados das perguntas do profissional

## Pipeline

```
[UI] botão Indicações (desktop: canto superior direito; mobile: header ao lado da sidebar)
  -> GET /api/clinical-chat/recommendations
  -> ?refresh=true força nova busca (rate limit 6/h)

[Orquestração] run-clinical-recommendations.ts
  1. cache 12h por userId (recommendations-cache.ts)
  2. getClinicalProfileSnapshot + getRecentChatSignals
  3. generateRecommendationQueries (Gemini Flash) → até 3 queries em inglês, sem PII
  4. searchClinicalEvidence (PubMed + Perplexity hybrid)
  5. até 8 artigos com matchedTopic opcional

[UI] ClinicalRecommendationsPanel — cards com link externo, tags do perfil, refresh
```

## Constantes (`constants.ts`)

| Constante | Valor |
|-----------|-------|
| `RECOMMENDATIONS_RECENT_SESSIONS` | 5 |
| `RECOMMENDATIONS_MAX_USER_SNIPPETS` | 12 |
| `RECOMMENDATIONS_MAX_QUERIES` | 3 |
| `RECOMMENDATIONS_MAX_ARTICLES` | 8 |
| `RECOMMENDATIONS_CACHE_TTL_MS` | 12 h |

## Cota e custo

- **Não** consome a cota mensal de 40 buscas do chat por mensagem (`evidence-quota.ts`).
- Refresh manual limitado: `CLINICAL_RECOMMENDATIONS_RATE_LIMIT` (6/h por email).
- Cache reduz chamadas repetidas às APIs externas.

## Privacidade

- Snippets de chat: `sanitizeText` + remoção de nomes próprios, CPF, telefone.
- Perguntas só administrativas (agenda/financeiro curtas) são filtradas.
- Queries de literatura sempre em inglês acadêmico, sem identificadores.

## UI

| Superfície | Componente |
|------------|------------|
| Desktop | `ClinicalRecommendationsTrigger` variant `floating` — canto superior direito |
| Mobile (thread) | `ClinicalRecommendationsTrigger` variant `header` — ao lado do botão pacientes |
| Painel | `ClinicalRecommendationsPanel` — modal sheet com cards |

Prefetch silencioso ao entrar em `/dashboard/clinical-chat` (cache hit na primeira abertura).

## Ficheiros

```
src/lib/clinical-chat/
  clinical-profile-snapshot.ts
  recent-chat-signals.ts
  generate-recommendation-queries.ts
  recommendations-cache.ts
  run-clinical-recommendations.ts

src/app/api/clinical-chat/recommendations/route.ts
src/components/dashboard/clinical-chat/ClinicalRecommendationsPanel.tsx
src/components/dashboard/clinical-chat/ClinicalRecommendationsTrigger.tsx
```

## Checklist ao alterar

1. Novas fontes de sinal → snapshot + prompt em `generate-recommendation-queries.ts`
2. Limites → `constants.ts` + tabela nesta skill
3. Cota/custo → manter separado do chat reativo; documentar aqui
4. UI Vera-like → cards com fonte (PubMed/Perplexity), snippet e link externo

## Relacionado

- [clinical-chat-patient-context](../clinical-chat-patient-context/SKILL.md) — chat reativo por paciente
- Estatísticas → `getClinicalStats` / `ClinicalInsights` — origem do perfil clínico
