-- ============================================================
-- RLS: catch-all de novembro/2026 (tabelas novas sem RLS).
--
-- Problema: a partir de 2026-10 várias tabelas novas entraram sem RLS na
-- própria migration. O catch-all anterior (20260726180000) só roda quando é
-- aplicado — cada migration posterior que faz CREATE TABLE sem RLS deixa a
-- tabela exposta ao PostgREST (anon/authenticated key) até a próxima varredura.
--
-- Impacto concreto, entre outras:
--   • patient_google_calendar_account (access_token / refresh_token)
--   • WhatsAppIdentity (phone_e164) / WhatsAppLinkCode
--   • ChannelInboundMessage, PendingAction, SharedHealthUpdate
--   • ServiceSpace, YieldOfferWindow, ProfessionalPatientLink,
--     ProfessionalMapInvite, CareScheduleItem, HealthProfileMember
--
-- Política aplicada (mesma convenção do repo, ver docs/RLS-REVIEW.md):
--   deny-all por policy (`USING (false) WITH CHECK (false)`), nome
--   `deny_postgrest_<tabela em minúsculas>`. Idempotente: ENABLE é no-op se já
--   estiver ligado, DROP POLICY IF EXISTS remove a policy antes de recriar.
--
-- Quem NÃO é afetado: o Prisma conecta como `postgres` (owner das tabelas) e
-- ignora RLS, então Server Actions, API v1, crons e workers seguem normais.
-- A política protege exclusivamente o caminho Supabase REST/Realtime.
-- ============================================================

DO $do$
DECLARE
  r record;
  p text;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND NOT rowsecurity
      -- Só tabelas de propriedade do utilizador atual (`postgres`). Tabelas
      -- geridas por `supabase_admin` (ex.: PostGIS `spatial_ref_sys`) não
      -- podem ter RLS alterado por este role e fariam a migration abortar.
      AND tableowner = current_user
    ORDER BY tablename
  LOOP
    p := 'deny_postgrest_' || lower(r.tablename);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p, r.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      p,
      r.tablename
    );
  END LOOP;
END $do$;
