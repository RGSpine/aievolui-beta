-- Trilha de auditoria das ações do titular sobre dados de saúde B2C
-- (LGPD art. 37 e art. 18). ADITIVA: tabela nova, sem alterar dados existentes.
--
-- Não guarda conteúdo clínico: apenas quem pediu (patient_id), qual perfil,
-- qual ação (DATA_EXPORT, PROFILE_DELETE, ...), sucesso/falha e metadados
-- técnicos não sensíveis.

CREATE TABLE "HealthDataAuditLog" (
  "id"                TEXT NOT NULL,
  "patient_id"        TEXT NOT NULL,
  "health_profile_id" TEXT,
  "action"            VARCHAR(48) NOT NULL,
  "success"           BOOLEAN NOT NULL DEFAULT true,
  "reason"            VARCHAR(300),
  "metadata"          JSONB,
  "created_at"        TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HealthDataAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HealthDataAuditLog_patient_id_created_at_idx"
  ON "HealthDataAuditLog" ("patient_id", "created_at");

CREATE INDEX "HealthDataAuditLog_health_profile_id_created_at_idx"
  ON "HealthDataAuditLog" ("health_profile_id", "created_at");

-- RLS deny-all para o PostgREST (Supabase anon/authenticated). O Prisma conecta
-- como owner e ignora RLS; a política protege apenas o caminho REST/Realtime.
ALTER TABLE "HealthDataAuditLog" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_postgrest_healthdataauditlog" ON "HealthDataAuditLog";
CREATE POLICY "deny_postgrest_healthdataauditlog"
  ON "HealthDataAuditLog"
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);
