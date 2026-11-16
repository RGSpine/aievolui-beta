# Canal WhatsApp

O Command Bus em `src/lib/commands` orquestra os mesmos serviços do app. Este diretório é o adaptador.

## Jornada

1. Pessoa se cadastra no app (Família ou Pro).
2. No app (`/mapa-saude/whatsapp`), gera um código curto `ABCD-1234` (10 min, uso único, só o hash vai para o banco).
3. Envia no WhatsApp da AI.Evolui: `vincular ABCD-1234`.
4. A partir daí, toda mensagem vira `ChannelEnvelope` e entra em `dispatchCommand`.
5. `whatsappChannelRenderer` formata a resposta (texto + botões Confirmar/Ajustar/Descartar).

## PR 1 — implementado

| Peça | Caminho |
|---|---|
| Webhook `GET`/`POST` | `src/app/api/channels/whatsapp/webhook/route.ts` |
| Assinatura HMAC | `src/lib/channels/whatsapp/signature.ts` |
| Parser do payload Meta | `src/lib/channels/whatsapp/payload.ts` |
| Ledger de idempotência | `src/lib/channels/whatsapp/inbound-ledger.ts` (`ChannelInboundMessage`) |
| Identidade telefone ↔ conta | `src/lib/channels/whatsapp/identity.ts` |
| Orquestração envelope → bus | `src/lib/channels/whatsapp/inbound.ts` |
| Código de vínculo | `src/lib/channels/whatsapp/link-code.ts` + `link.ts` (`WhatsAppLinkCode`) |
| Server actions | `src/app/actions/whatsapp-link.ts` |
| UI de vínculo | `src/app/(b2c)/mapa-saude/whatsapp/page.tsx` + `WhatsappLinkPanel.tsx` |
| Cloud API (reply) | `src/lib/channels/whatsapp/cloud-api.ts` |

### Garantias

- **Assinatura obrigatória** em produção: sem `WHATSAPP_APP_SECRET` ou com HMAC inválido → `401`.
- **Idempotência**: `@@unique([channel, messageId])`. Reentrega devolve a mesma resposta sem reprocessar.
- **Telefone em claro nunca é persistido** no ledger — só SHA-256 (`fromHash`).
- **Não vinculado** → instrução de vínculo; nenhum dado é exposto.
- **Mutação sempre como rascunho** (`applyMode: "draft"`) — WhatsApp é assíncrono; nada é aplicado sem Confirmar.
- **R2 curto-circuita**: emergência responde antes de qualquer handler/LLM.

## Próximos PRs

- **PR 2**: roteamento por `replyId` dos botões (Confirmar/Ajustar/Descartar) para `confirmPendingAction`.
- **PR 3**: áudio/mídia (download da Cloud API → pipeline do intake).
- **PR 4**: janela de 24h, templates Meta e opt-out.
- **PR 5**: separação dos números Família/Pro e métricas por intent.

## Env (sem `NEXT_PUBLIC_`)

Ver `env.ts`: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `WHATSAPP_FAMILY_PHONE_NUMBER_ID`, `WHATSAPP_PRO_PHONE_NUMBER_ID`, `WHATSAPP_PUBLIC_NUMBER` (usado no link `wa.me` do app).

## Configuração na Meta

- Webhook URL: `https://<domínio>/api/channels/whatsapp/webhook`
- Verify token: o mesmo de `WHATSAPP_VERIFY_TOKEN`.
- Assinar o campo `messages`.
