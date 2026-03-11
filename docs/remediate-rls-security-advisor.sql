-- =============================================================================
-- Remediação: erros do Security Advisor (RLS Disabled + Sensitive Columns)
-- Execute no SQL Editor do Supabase (Dashboard → SQL Editor).
-- Se alguma tabela não existir no seu projeto, comente ou remova o bloco.
-- Se a tabela de pacientes for "Patient" (Prisma), troque "patients" por "Patient" abaixo.
-- =============================================================================

-- 1) public.tenants
ALTER TABLE IF EXISTS public.tenants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "block_public_api_tenants" ON public.tenants;
CREATE POLICY "block_public_api_tenants" ON public.tenants
  FOR ALL USING (false) WITH CHECK (false);

-- 2) public.patients (ou "Patient" se for o nome real da tabela Prisma)
ALTER TABLE IF EXISTS public.patients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "block_public_api_patients" ON public.patients;
CREATE POLICY "block_public_api_patients" ON public.patients
  FOR ALL USING (false) WITH CHECK (false);

-- Alternativa se a tabela for "Patient" (Prisma, nome com P maiúsculo):
-- ALTER TABLE IF EXISTS public."Patient" ENABLE ROW LEVEL SECURITY;
-- DROP POLICY IF EXISTS "block_public_api_patients" ON public."Patient";
-- CREATE POLICY "block_public_api_patients" ON public."Patient"
--   FOR ALL USING (false) WITH CHECK (false);

-- Tabelas Prisma (se o linter apontar com outro nome, ative os blocos necessários):
-- ALTER TABLE IF EXISTS public."Evolution" ENABLE ROW LEVEL SECURITY;
-- DROP POLICY IF EXISTS "block_public_api_evolution" ON public."Evolution";
-- CREATE POLICY "block_public_api_evolution" ON public."Evolution" FOR ALL USING (false) WITH CHECK (false);
-- ALTER TABLE IF EXISTS public."User" ENABLE ROW LEVEL SECURITY;
-- DROP POLICY IF EXISTS "block_public_api_user" ON public."User";
-- CREATE POLICY "block_public_api_user" ON public."User" FOR ALL USING (false) WITH CHECK (false);

-- 3) public.appointments
ALTER TABLE IF EXISTS public.appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "block_public_api_appointments" ON public.appointments;
CREATE POLICY "block_public_api_appointments" ON public.appointments
  FOR ALL USING (false) WITH CHECK (false);

-- 4) public.interaction_logs
ALTER TABLE IF EXISTS public.interaction_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "block_public_api_interaction_logs" ON public.interaction_logs;
CREATE POLICY "block_public_api_interaction_logs" ON public.interaction_logs
  FOR ALL USING (false) WITH CHECK (false);

-- =============================================================================
-- Efeito: acesso via PostgREST (anon/authenticated) a essas tabelas fica
-- bloqueado. O app que usa Prisma com a connection string (role com BYPASSRLS)
-- continua funcionando normalmente.
-- Depois, clique em "Rerun linter" no Security Advisor para limpar os erros.
-- =============================================================================
