-- Opt-out de envio proativo no WhatsApp ("parar" / "voltar").
--
-- Conversa reativa (resposta a uma mensagem do usuário) continua liberada:
-- a Meta exige janela de 24h, mas o usuário está falando com a gente.
-- O opt-out bloqueia apenas template/envio iniciado pela plataforma.

ALTER TABLE "WhatsAppIdentity"
  ADD COLUMN IF NOT EXISTS "opt_out_at" TIMESTAMP(3);
