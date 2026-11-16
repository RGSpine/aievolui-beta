# Command Bus — Onda 1

Orquestra o aplicativo atrás de um barramento canal-agnóstico. WhatsApp e afiliados ficam preparados (stubs), sem webhook nem busca real de preços.

## Premissas

- Cadastro continua no app. Depois (Onda 2), o agente WhatsApp **traduz** mensagens nos mesmos comandos deste bus.
- Não vendemos produtos. Onda 3 envia **links de afiliado** (Amazon, ML, Shopee, farmácias).
- Handlers não conhecem WhatsApp — só `ChannelEnvelope` + serviços existentes.

## Módulos

| Peça | Caminho |
|---|---|
| Tipos / envelope | `src/lib/commands/types.ts` |
| Registry | `src/lib/commands/registry.ts` |
| Router (R2 + léxico) | `src/lib/commands/router.ts` |
| PendingAction (HMAC) | `src/lib/commands/pending-action.ts` |
| Handlers B2C/B2B | `src/lib/commands/handlers/*` |
| Registro | `ensureCommandHandlersRegistered()` |
| Canal app / WA stub | `src/lib/channels/*` |
| Afiliados stub | `src/lib/commerce/affiliate/*` |

## Prisma

- `PendingAction` — rascunho Confirmar / Descartar
- `WhatsAppIdentity` — telefone ↔ auth (sem webhook ainda)

## Agenda / Yield

`processAgendaIntakeForUser` e `processYieldIntakeForUser` aceitam:

- `applyMode: "auto"` (padrão, UI atual)
- `applyMode: "draft"` → grava `PendingAction` e devolve `pending.nonce`

Confirmar: `confirmPendingAction` + `confirmAndApplyB2bPending`.

## Env (sem NEXT_PUBLIC_)

- `PENDING_ACTION_HMAC_SECRET` (ou `AUTH_SECRET`)
- WhatsApp Onda 2: ver `src/lib/channels/whatsapp/env.ts`
- Afiliados Onda 3: `AFFILIATE_COMPARE_ENABLED`, `AMAZON_ASSOCIATES_TAG`, `MERCADO_LIVRE_AFFILIATE_ID`, `SHOPEE_AFFILIATE_ID`, `PHARMACY_AFFILIATE_ID`

## Uso rápido

```ts
import { runCommand } from "@/lib/commands";

const result = await runCommand({
  envelope: {
    channel: "app",
    messageId: "local-1",
    subjectKey: healthProfileOwnerId,
    subjectKind: "patient",
    healthProfileId,
    text: "Quais minhas tarefas?",
    applyMode: "auto",
  },
  explicitIntent: "b2c.health_chat",
});
```
