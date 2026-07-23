# Roadmap — Rate Limit & proteção na borda (AI.Evolui)

**Status atual (2026-07):** Edge rate limit com Upstash/KV (`KV_REST_API_*`), 3 níveis (Auth / IA / API), fail-closed Auth+IA em produção, toast 429 no PWA, testes unitários + smoke Redis.

---

## Já implementado

| Camada | O quê |
|--------|--------|
| Edge Auth | 5 req / IP / 15 min |
| Edge IA | 15 req / min por IP (+ por user se houver cookie) |
| Edge API | 100 req / IP / min |
| Fail-closed prod | Auth/IA → 503 se Redis ausente ou erro |
| Node `enforceRateLimit` | Login, signup, IA, Stripe, fiscal… |
| UX | Toast 429 no browser |

---

## Reforços opcionais (quando implementar)

### P1 — Próximas 2–4 semanas (após estabilizar deploy)

| Item | Quando | Por quê |
|------|--------|---------|
| **Alertas 429/503** (Sentry ou log → Slack) | Assim que Edge estiver em produção 1 semana | Saber se há ataque ou Redis instável |
| **Loadtest pós-deploy** no Preview (CI opcional) | No próximo ciclo de CI | Evitar regressão silenciosa do middleware |
| **CAPTCHA / Turnstile** após 3 falhas de login | Se houver pico de credential stuffing | Auth Edge sozinho não impede bots lentos distribuídos |

### P2 — 1–2 meses (hardening)

| Item | Quando | Por quê |
|------|--------|---------|
| **Vercel Firewall / Attack Challenge Mode** | Antes de campanha de marketing ou se tráfego crescer | DDoS L7 sem gastar Redis |
| **Rate limit Edge em Server Actions pesadas** (paths `/dashboard/new-evolution` POST, etc.) | Se métricas mostrarem abuso via actions | Hoje actions dependem do Node `enforceRateLimit` |
| **Limite por device_id / access-session** | Se houver abuso com VPN rotativa | Complementa IP (fácil de rotacionar) |

### P3 — Trimestre / escala

| Item | Quando | Por quê |
|------|--------|---------|
| **Fail-closed também na API geral** em produção | Só se Redis tiver SLA alto e monitoramento | Mais seguro, mas saúde/health e mobile sofrem se KV cair |
| **Quotas por plano** (FREE mais baixo que PRO) na Edge | Quando billing/planos estiverem estáveis na claim JWT | Evita abuso dentro do limite “legal” de 15/min |
| **WAF regras custom** (geo, ASN, bot score) | Tráfego internacional ou incidentes | Custo/complexidade só se valer a pena |

---

## O que **não** fazer agora

- Loadtest agressivo de IA autenticada em produção (custo LLM + risco de lockout).
- Abrir Redis com `NEXT_PUBLIC_*`.
- Baixar Auth para < 5/15 min sem medir falsos positivos (clínicos em NAT compartilhado).

---

## Como validar em produção (carga controlada)

```bash
# 1) Preferir Preview primeiro
BASE_URL=https://<preview>.vercel.app ./scripts/loadtest-edge-ratelimit.sh

# 2) Produção (bloqueia SEU IP no login ~15 min se Auth Edge estiver ativo)
BASE_URL=https://www.aievolui.com.br LOADTEST_CONFIRM=YES ./scripts/loadtest-edge-ratelimit.sh
```

Ou: `npm run test:loadtest-edge` (com as mesmas env vars).

---

## Critérios para puxar um item do roadmap

1. **Incidente real** (ataque, fatura IA alta) → puxar CAPTCHA / Firewall na mesma semana.
2. **Crescimento >2× usuários ativos** → revisar quotas por plano + Challenge Mode.
3. **Redis downtime >1×/mês** → alertas + avaliar fail-closed da API geral vs. rede de segurança Node.
