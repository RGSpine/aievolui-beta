-- =============================================================================
-- AI.Evolui — Script de Auditoria RLS (Row Level Security)
-- Execute no SQL Editor do Supabase: Dashboard → SQL Editor → New query
-- =============================================================================

-- Lista todas as tabelas do schema public com status RLS e policies
WITH tables_in_public AS (
  SELECT c.relname AS table_name
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
  ORDER BY c.relname
),
rls_status AS (
  SELECT
    schemaname,
    tablename,
    rowsecurity AS rls_enabled
  FROM pg_catalog.pg_tables
  WHERE schemaname = 'public'
),
policies_list AS (
  SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual AS using_expression,
    with_check AS with_check_expression
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
)
SELECT
  t.table_name AS "Tabela",
  CASE WHEN r.rls_enabled THEN 'enabled' ELSE 'disabled' END AS "RLS",
  COALESCE(
    (SELECT string_agg(
      p.policyname || ' (' || p.cmd || ')' || E'\n  USING: ' || COALESCE(p.using_expression::text, 'NULL') || E'\n  WITH CHECK: ' || COALESCE(p.with_check_expression::text, 'NULL'),
      E'\n---\n'
    )
    FROM policies_list p
    WHERE p.tablename = t.table_name),
    '(nenhuma policy)'
  ) AS "Policies (nome, comando, USING, WITH CHECK)"
FROM tables_in_public t
LEFT JOIN rls_status r ON r.tablename = t.table_name
ORDER BY t.table_name;


-- =============================================================================
-- Resumo: contagem de tabelas com RLS desligado (CRÍTICO para multi-tenant)
-- =============================================================================
SELECT
  COUNT(*) FILTER (WHERE NOT rowsecurity) AS "Tabelas com RLS DESLIGADO",
  COUNT(*) FILTER (WHERE rowsecurity) AS "Tabelas com RLS LIGADO",
  COUNT(*) AS "Total tabelas public"
FROM pg_catalog.pg_tables
WHERE schemaname = 'public'
  AND tablename NOT LIKE 'pg_%';


-- =============================================================================
-- Detalhe de cada policy (formato alternativo, uma linha por policy)
-- =============================================================================
SELECT
  tablename AS "Tabela",
  policyname AS "Policy",
  cmd AS "Comando",
  qual::text AS "USING",
  with_check::text AS "WITH CHECK"
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
