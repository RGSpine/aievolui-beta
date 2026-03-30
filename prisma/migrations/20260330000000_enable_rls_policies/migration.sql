-- ============================================================
-- MIGRAÇÃO: Habilitar Row Level Security (RLS) nas tabelas
-- sensíveis do AI.Evolui (conformidade LGPD).
--
-- IMPORTANTE:
--   • O Prisma conecta como "postgres" (superuser) → bypassa RLS
--     por padrão. Estas políticas protegem acessos via PostgREST
--     (Supabase REST API / anon / authenticated keys).
--   • Políticas usam JOIN com "User".auth_user_id para mapear
--     o UUID do Supabase Auth (auth.uid()) ao CUID do Prisma.
-- ============================================================

-- ------------------------------------------------------------
-- 1. PATIENT
-- ------------------------------------------------------------
ALTER TABLE "Patient" ENABLE ROW LEVEL SECURITY;

-- Leitura: apenas o dono do paciente
CREATE POLICY "patient_select_own" ON "Patient"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "Patient"."userId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- Inserção: apenas o próprio usuário pode criar pacientes para si
CREATE POLICY "patient_insert_own" ON "Patient"
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "Patient"."userId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- Atualização: apenas o dono
CREATE POLICY "patient_update_own" ON "Patient"
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "Patient"."userId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- Deleção: apenas o dono
CREATE POLICY "patient_delete_own" ON "Patient"
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "Patient"."userId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- ------------------------------------------------------------
-- 2. EVOLUTION
-- ------------------------------------------------------------
ALTER TABLE "Evolution" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "evolution_select_own" ON "Evolution"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "Evolution"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "evolution_insert_own" ON "Evolution"
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "Evolution"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "evolution_update_own" ON "Evolution"
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "Evolution"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "evolution_delete_own" ON "Evolution"
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "Evolution"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- ------------------------------------------------------------
-- 3. PATIENTMETRIC
-- ------------------------------------------------------------
ALTER TABLE "PatientMetric" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "patientmetric_select_own" ON "PatientMetric"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientMetric"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientmetric_insert_own" ON "PatientMetric"
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientMetric"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientmetric_update_own" ON "PatientMetric"
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientMetric"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientmetric_delete_own" ON "PatientMetric"
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientMetric"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- ------------------------------------------------------------
-- 4. PATIENTEXAM
-- ------------------------------------------------------------
ALTER TABLE "PatientExam" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "patientexam_select_own" ON "PatientExam"
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientExam"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientexam_insert_own" ON "PatientExam"
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientExam"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientexam_update_own" ON "PatientExam"
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientExam"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

CREATE POLICY "patientexam_delete_own" ON "PatientExam"
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM "Patient" p
      JOIN "User" u ON u.id = p."userId"
      WHERE p.id = "PatientExam"."patientId"
        AND u.auth_user_id = auth.uid()::text
    )
  );

-- ------------------------------------------------------------
-- 5. USER — proteger dados de perfil
-- ------------------------------------------------------------
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;

-- Cada usuário só vê/edita seu próprio perfil via PostgREST
CREATE POLICY "user_select_own" ON "User"
  FOR SELECT
  USING (auth_user_id = auth.uid()::text);

CREATE POLICY "user_update_own" ON "User"
  FOR UPDATE
  USING (auth_user_id = auth.uid()::text);

-- Inserção de novos usuários é exclusiva do service_role (NextAuth/Admin)
-- (sem policy INSERT = bloqueia via PostgREST; Prisma/postgres bypassa)
