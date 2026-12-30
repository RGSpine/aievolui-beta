-- Resposta idempotente com botões: a Meta reentrega o mesmo messageId
-- quando não recebe 200 a tempo. Guardar os botões permite reenviar
-- exatamente o que foi gerado, sem reexecutar o comando.

ALTER TABLE "ChannelInboundMessage"
  ADD COLUMN IF NOT EXISTS "reply_buttons" JSONB;

-- ID da mensagem enviada pela Cloud API (auditoria de entrega).
ALTER TABLE "ChannelInboundMessage"
  ADD COLUMN IF NOT EXISTS "outbound_message_id" VARCHAR(200);
