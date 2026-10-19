# Proteção de billing — rotas LLM (AI.Evolui)

Este doc cobre o **teto por request** (anti-abuso). Economia por desenho de pipeline (risco, cache R0, zero-LLM, Flash vs Pro, DeepSeek condicional) e **orçamento soft diário de tokens** (`AI_TOKEN_BUDGET_*`, hard opcional `AI_TOKEN_BUDGET_HARD=1`) estão em [`AI-ORCHESTRATOR-TOKEN-ECONOMY.md`](./AI-ORCHESTRATOR-TOKEN-ECONOMY.md).

## Isolamento de API keys

Chaves de LLM ficam **somente no servidor** (sem `NEXT_PUBLIC_`):

| Variável | Uso |
|----------|-----|
| `GEMINI_API_KEY` | Google Gemini |
| `DEEPSEEK_API_KEY` | Fallback texto |
| `PERPLEXITY_API_KEY` | Evidência Ester (opcional) |

Nunca prefixar com `NEXT_PUBLIC_`.

## Redis (já configurado)

Integração Vercel → **Upstash for Redis** `aievolui-ratelimit` (Free).

| Variável | Obrigatória |
|----------|-------------|
| `KV_REST_API_URL` | Sim (Vercel KV / Upstash) |
| `KV_REST_API_TOKEN` | Sim |
| `KV_REST_API_READ_ONLY_TOKEN` | Opcional |
| `KV_URL` | Opcional |

Fallback aceito: `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`.

**Free é suficiente** para o volume atual (rate limit = poucos cmds Redis/request). Upgrade Pay-as-you-go quando passar ~10k cmds/dia com frequência.

## Limites de IA (minuto + hora)

Configuráveis **só no servidor** (Edge + Node leem as mesmas envs):

| Variável | Default | Significado |
|----------|---------|-------------|
| `AI_RATE_LIMIT_PER_MINUTE` | `15` | Burst por IP e por usuário |
| `AI_RATE_LIMIT_PER_HOUR` | `60` | Teto anti exaustão financeira |

Aplicado em:

1. **Edge** (`proxy.ts` → `edge-ratelimit.ts`) — `/api/evolution`, `/api/clinical-chat`, métricas, finance-agent, office-finance, agenda, `/api/v1/evolution`, `/api/v1/agenda/intake`, etc.
2. **Node** — `enforceAiBillingRateLimit` / `requireApiV1AiAuth` nas mesmas rotas LLM + Server Actions (`generateEvolution`, revisão, métricas visuais, documentos clínicos).

Em produção, se Redis falhar nessas rotas → **503 fail-closed**.

## Como configurar na Vercel

1. Project → Settings → Environment Variables  
2. Confirme `KV_REST_API_URL` e `KV_REST_API_TOKEN` (All Environments)  
3. `AI_RATE_LIMIT_PER_MINUTE=15` e `AI_RATE_LIMIT_PER_HOUR=60` — Production / Preview / Development (já aplicadas; ajuste e redeploy se mudar o teto)  
4. Redeploy após alterar limites

## Testes

```bash
npm run test:edge-ratelimit
npm run test:rate-limit-adversarial
```
