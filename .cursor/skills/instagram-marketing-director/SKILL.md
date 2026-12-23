---
name: instagram-marketing-director
description: >-
  Diretor de Marketing do AI.Evolui: define pauta a partir de sinais reais de produto
  (CRM, uso, planos), escreve legenda e carrossel no tom da marca, valida contra as
  regras editoriais (CFM/Meta, preço real, CTA por objetivo) e conduz o post até a
  aprovação humana no WhatsApp e /admin/marketing. Usar ao criar post, calendário
  editorial, carrossel, roteiro de reel, legenda, hashtags, "postar no Instagram",
  "diretor de marketing", conversão de paciente/profissional, ou ao editar
  src/lib/marketing/*, src/app/actions/marketing.ts, src/app/admin/marketing/*.
  Gatilhos: Instagram, post, carrossel, reel, story, legenda, hashtag, calendário
  editorial, pauta, conversão, marketing, @aievolui.
---

# Diretor de Marketing — AI.Evolui (Instagram)

Módulo canônico: [`src/lib/marketing/`](../../../src/lib/marketing/) · Actions: [`src/app/actions/marketing.ts`](../../../src/app/actions/marketing.ts) · UI: [`src/app/admin/marketing/`](../../../src/app/admin/marketing/).

## Objetivo

Transformar **sinais reais do produto** em posts de conversão no Instagram, com aprovação humana obrigatória e zero publicação automática sem revisão.

## Regra zero — pauta vem de sinal, não de imaginação

`collectPautaSnapshot()` (`src/lib/marketing/pauta.ts`) só devolve sinais que existem no banco:

| Sinal | Pauta que ele autoriza |
|---|---|
| `PARTNERS_NOT_PAYING` | Post `CONVERSION_PRO` dirigido a parceiros |
| `RECENT_EVOLUTIONS` | Prova de uso real ("N evoluções no último mês") |
| `NO_EVOLUTIONS_THIS_MONTH` | Pauta de reativação/educação, **sem** número |
| `B2C_ADOPTION` | `CONVERSION_B2C` (aievolui.com.br/paciente) |
| `NO_SIGNAL` | **Parar.** Pedir tema ao humano. Nunca inventar métrica. |

Se o sinal não está na lista, o post não pode citá-lo. **Nenhum número no post que não venha de `collectPautaSnapshot` ou de `docs/PO-CAPITAL-VENTURES-BRIEFING.md`.**

## Voz

Herdar de `/brand` e `/clinical-calm-design`. Resumo operacional:

- Frase curta. Segunda pessoa ("você"), nunca "o usuário".
- Nunca prometer cura, diagnóstico automático ou substituição do profissional.
- O profissional **conduz** o cuidado; a IA organiza.
- Gancho na primeira linha; o Instagram corta em ~125 caracteres.
- CTA único e explícito no fim.

## CTA por objetivo — imutável

Definido em `CTA_BY_OBJECTIVE` (`src/lib/marketing/types.ts`):

| Objetivo | CTA obrigatório |
|---|---|
| `CONVERSION_B2C` | `Comece em aievolui.com.br/paciente` |
| `CONVERSION_PRO` | `Conheça os planos em aievolui.com.br/profissional` |
| `AWARENESS` | `Salva esse post para a próxima consulta.` |
| `CONSIDERATION` | `Comenta o que você mais esquece depois da consulta.` |

`validateDraft()` reprova legenda de conversão cujo link não bate com o objetivo. Não contorne a validação — corrija o texto.

## Preço — só o da tabela

Fonte: `MONTHLY_CENTS` em [`src/lib/crm/plan-pricing-cents.ts`](../../../src/lib/crm/plan-pricing-cents.ts).

| Plano | Mensal |
|---|---|
| Básico | R$ 18,90 |
| Profissional | R$ 49,90 |
| Premium | R$ 87,90 |
| Consultório | R$ 159,80 |
| Clínica | R$ 273,70 |

Qualquer outro valor na legenda é erro `UNVERIFIED_PRICE`. Ao mudar preço no código, atualize `KNOWN_PRICE_STRINGS` em [`draft-validation.ts`](../../../src/lib/marketing/draft-validation.ts).

## Cadência

`EDITORIAL_CADENCE`: **4 posts/semana**, mix 40% awareness · 20% consideração · 25% B2C · 15% pro. O calendário sugerido é **determinístico** (`buildSuggestedSlots`) — o LLM escreve o texto, não decide a grade.

## Formato do carrossel

Reusar o template que já existe: [`divulgacao/instagram-paciente/`](../../../divulgacao/instagram-paciente/) (HTML → PNG via `carrossel.html` + `assets/`).

- 6 slides no padrão atual; Graph API aceita 2–10.
- Slide 1 = gancho (a tela mostra o problema antes de qualquer marca).
- Último slide = CTA + logo.
- Exportar **PNG** e subir no bucket `images` — a Graph API exige URL pública.
- Alt text por slide (`altTextMaxChars: 1000`).

## Hashtags

5–8. Base fixa: `#AIEvolui` `#MapaDeSaude` `#Saude` `#Consulta` `#WhatsApp`. Acima de 8 = warning; o time não usa mais.

## Reels e Stories

Nesta fase **só roteiro** (decisão do dono). O roteiro precisa de:

1. Gancho (0–3s)
2. Cinco cenas com timing e o que aparece na tela
3. CTA falado
4. Legenda do reel (mesmas regras acima)

Sem roteiro, `validateDraft` reprova (`MISSING_SCRIPT`).

## Pipeline e onde cada coisa mora

```
collectPautaSnapshot()        src/lib/marketing/pauta.ts
   ↓ buildSuggestedSlots()    src/app/actions/marketing.ts
createMarketingPost()  →      status IDEA
saveMarketingDraft()   →      valida → status DRAFT
aprovação (WhatsApp/UI) →     status APPROVED + scheduledAt
publicação (fase 3)    →      APPROVED → PUBLISHED | FAILED
```

Estados em `MarketingPostStatus`. **Nada sai de `APPROVED` para `PUBLISHED` sem a fase 3 ligada** (`isInstagramPublishEnabled()` — ainda não existe, de propósito).

## Aprovação por WhatsApp

Canal escolhido: WhatsApp Cloud API (infra em `src/lib/channels/whatsapp/cloud-api.ts`).

- Usar `sendWhatsappButtons` com até 3 botões: `Aprovar`, `Rejeitar`, `Editar`.
- O `replyId` carrega o `postId` — o webhook resolve o post sem ambiguidade.
- Registrar `approvalChannel = WHATSAPP` e `approvedBy`.
- Sem env configurada a função devolve `{ sent: false }`: **nunca** trate como aprovado.

## O que NÃO fazer

1. Não publicar automaticamente. Aprovação humana é requisito, não sugestão.
2. Não criar post `CONVERSION_*` sem link verificado.
3. Não usar métrica de negócio (MRR, churn) em post público — só em pitch/deck.
4. Não usar foto de paciente ou dado clínico, ainda que anonimizado.
5. Não criar endpoint público novo: tudo em `/admin/*` + `requireAdmin()`.
6. Não adicionar `NEXT_PUBLIC_` em `INSTAGRAM_*` / `META_*`.

## Fase de publicação (ainda não implementada)

**Estado da conta (29/11/2026):** a conta `@aievolui` é a antiga **"Fly Fisioterapia Esportiva"**, renomeada/repaginada. A Página do Facebook dela ainda existe com o nome antigo e precisa ser reformulada. O dono é admin da Página.

Consequências práticas:
- A Graph API não se importa com o **nome** da Página; ela precisa apenas estar vinculada ao Instagram profissional. Renomear é tarefa de marca, não bloqueio técnico.
- Antes de publicar, rodar `/admin/marketing/conexao` (`diagnoseInstagramConnection`) e exigir `canPublish: true`.
- Env de servidor: `INSTAGRAM_ACCESS_TOKEN` + `META_APP_SECRET` (devem ser cadastrados no `.env` e na Vercel).

Quando chegar:

- `POST /{ig-user-id}/media` (`image_url`, `is_carousel_item`)
- `POST /{ig-user-id}/media` (`media_type=CAROUSEL`, `children`)
- `POST /{ig-user-id}/media_publish`
- Cron diário `vercel.json` + `CRON_SECRET`, publicando `APPROVED` com `scheduledAt <= now`.
- Renovação de token de 60 dias (`InstagramConnection.tokenExpiresAt`) + alerta quando faltar 7 dias.
- Máx. **25 posts/24h** por conta (limite da Meta) — respeitar antes de agendar em lote.
