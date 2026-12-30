-- Auditoria de acesso a exames/documentos de pacientes (LGPD art. 37 e art. 46).
-- ADITIVA: tabela nova; não altera dados existentes.
--
-- Guarda apenas metadados técnicos (quem, qual arquivo, quando). Nunca o
-- conteúdo clínico nem a URL assinada.

CREATE TABLE IF NOT EXISTS "PatientExamAccessLog" (
  "id"                 TEXT NOT NULL,
  "exam_id"            TEXT NOT NULL,
  "patient_id"         TEXT NOT NULL,
  "storage_path"       VARCHAR(512),
  "actor_user_id"      TEXT,
  "actor_tenant_id"    TEXT,
  "actor_auth_user_id" TEXT,
  "context"            VARCHAR(32) NOT NULL DEFAULT 'exam_file',
  "download"           BOOLEAN NOT NULL DEFAULT false,
  "ip_address"         VARCHAR(64),
  "user_agent"         VARCHAR(300),
  "created_at"         TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PatientExamAccessLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PatientExamAccessLog_exam_id_created_at_idx"
  ON "PatientExamAccessLog" ("exam_id", "created_at");

CREATE INDEX IF NOT EXISTS "PatientExamAccessLog_patient_id_created_at_idx"
  ON "PatientExamAccessLog" ("patient_id", "created_at");

CREATE INDEX IF NOT EXISTS "PatientExamAccessLog_actor_user_id_created_at_idx"
  ON "PatientExamAccessLog" ("actor_user_id", "created_at");

-- RLS deny-all para o caminho PostgREST (Supabase anon/authenticated).
-- O Prisma conecta como owner e ignora RLS; a política protege apenas REST/Realtime.
ALTER TABLE "PatientExamAccessLog" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_postgrest_patientexamaccesslog" ON "PatientExamAccessLog";
CREATE POLICY "deny_postgrest_patientexamaccesslog"
  ON "PatientExamAccessLog"
  FOR ALL
  TO PUBLIC
  USING (false)
  WITH CHECK (false);
