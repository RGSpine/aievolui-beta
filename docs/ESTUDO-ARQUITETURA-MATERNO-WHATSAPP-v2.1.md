# AI.Evolui — Estudo de Arquitetura v2.1

**Foco:** gestantes, mães, pais, avós e cuidadores · crianças 0–6 · WhatsApp como interface · afiliados · Command Bus  
**Data:** 9–10 de novembro de 2026  
**Mudança vs v2:** jornada clarificada · comércio = afiliados (não venda) · ordem das ondas: orquestrar app primeiro

---

## Premissas revisadas

1. **Jornada:** cadastro no aplicativo → depois conversa com “AI.Evolui” no WhatsApp. O agente **interpreta e traduz** mensagens nos **mesmos comandos** do app (Command Bus).
2. **WhatsApp e afiliados são a cereja do bolo** — entram depois do bus.
3. **Comércio:** não vendemos. Foto/receita → extrair itens → melhores ofertas em Amazon / Mercado Livre / Shopee / farmácias → **links de afiliado**. Monetização = comissão. Sem checkout Meta, sem carrinho próprio, sem venda de controlados.

---

## Estratégia em ondas

| Onda | Escopo | Status |
|---|---|---|
| **1 — Command Bus** | Orquestrar o app: envelope, registry, PendingAction, handlers B2C/B2B, stubs WA + afiliados | **Em implementação** |
| **2 — WhatsApp** | Webhook, vínculo telefone, adaptador, botões Confirmar | Depois |
| **3 — Afiliados** | Providers reais + ranking de preço + disclosure | Depois |

Fora destas ondas (por enquanto): núcleo familiar multi-cuidador, bandit, Pix nativo, JSpace AgentMessage, schema gestação.

---

## Onda 1 — terreno no código

- `src/lib/commands/*` — bus canal-agnóstico
- `PendingAction` + `WhatsAppIdentity` (Prisma)
- Agenda/yield: `applyMode: "auto" | "draft"`
- `src/lib/channels/whatsapp/*` — renderer stub + env keys
- `src/lib/commerce/affiliate/*` — contrato + mock + feature flag
- Doc: `docs/COMMAND-BUS-ONDA-1.md`

---

## Guardrails permanentes

- R2 obstétrico/pediátrico com texto fixo (sem LLM, sem comércio)
- Separação clínico × comercial
- Só links de afiliado (nunca checkout na plataforma)
- Consentimento do responsável (LGPD art. 14) antes de dado da criança sair do app
- Nenhuma secret com `NEXT_PUBLIC_`

---

*Espelho do plano Onda 1. Detalhe operacional em docs/COMMAND-BUS-ONDA-1.md.*
