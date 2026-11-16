# Canal WhatsApp (terreno — Onda 2)

O Command Bus em `src/lib/commands` já orquestra os mesmos serviços do app. Este diretório só prepara o adaptador.

## Jornada

1. Pessoa se cadastra no app (Família ou Pro).
2. No app, gera vínculo QR / `wa.me` → grava `WhatsAppIdentity` (model Prisma já existe).
3. Mensagens no WhatsApp entram no webhook (ainda **não** implementado).
4. Adaptador monta `ChannelEnvelope` e chama `dispatchCommand`.
5. `whatsappChannelRenderer` formata a resposta (texto + botões Confirmar).

## Não fazer nesta onda

- `/api/whatsapp/webhook`
- Templates Meta / cobrança de janela
- Envio Cloud API além do outbound admin atual (`notify-admin-lead.ts`)

## Env (sem `NEXT_PUBLIC_`)

Ver `env.ts`: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, phone number IDs Família/Pro.
