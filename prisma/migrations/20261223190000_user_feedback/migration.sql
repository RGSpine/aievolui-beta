-- Feedback opcional do profissional com consentimento explícito para prova
-- social no site (LGPD: finalidade específica, data registrada, revogável).
-- ADITIVA: tabela nova, nada é alterado em tabelas existentes.
--
-- NÃO guarda dados identificáveis de paciente.

CREATE TABLE "UserFeedback" (
  "id"                        TEXT NOT NULL,
  "user_id"                   TEXT NOT NULL,
  "rating"                    INTEGER NOT NULL,
  "comment"                   TEXT,
  "profession"                VARCHAR(120),
  "city"                      VARCHAR(120),
  "display_consent"           BOOLEAN NOT NULL DEFAULT false,
  "display_consent_at"        TIMESTAMPTZ(6),
  "display_consent_revoked_at" TIMESTAMPTZ(6),
  "status"                    VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  "approved_at"               TIMESTAMPTZ(6),
  "approved_by"               VARCHAR(200),
  "created_at"                TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"                TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserFeedback_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserFeedback_rating_check" CHECK ("rating" >= 0 AND "rating" <= 10)
);

CREATE INDEX "UserFeedback_status_idx" ON "UserFeedback" ("status");
CREATE INDEX "UserFeedback_user_id_created_at_idx" ON "UserFeedback" ("user_id", "created_at");
CREATE INDEX "UserFeedback_status_display_consent_rating_idx"
  ON "UserFeedback" ("status", "display_consent", "rating");

ALTER TABLE "UserFeedback"
  ADD CONSTRAINT "UserFeedback_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS deny-all para o PostgREST (Supabase anon/authenticated). O Prisma conecta
-- como owner e ignora RLS; a política protege apenas o caminho REST/Realtime.
ALTER TABLE "UserFeedback" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_postgrest_userfeedback" ON "UserFeedback";
CREATE POLICY "deny_postgrest_userfeedback"
  ON "UserFeedback"
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);
