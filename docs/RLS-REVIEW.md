# RLS — convenção de revisão (atualizado dez/2026)

> Complementa e atualiza `docs/RLS-REVIEW-2026-06.md`. Leia os dois juntos:
> este documento é a **regra operacional**; o de junho é o diagnóstico da época.

## 1. Modelo de segurança (o que a RLS protege)

```
Browser / App mobile ──► Next.js (Server Actions, /api/v1) ──► Prisma (role "postgres") ──► Postgres
                                         │                        └── owner: ignora RLS (bypass)
                                         └── Supabase Auth (sessão) / Storage (signed URL)

Cliente malicioso ──► PostgREST do Supabase (anon key + JWT) ──► RLS decide ──► deny-all por padrão
```

- **Caminho do app (Prisma)** conecta como `postgres`, **owner** das tabelas criadas pelas
  migrations → a RLS **não** o afeta. Isolamento entre profissionais aqui depende dos filtros
  `userId`/escopo de tenant na aplicação.
- **Caminho PostgREST/Realtime** é o risco real: a `anon key` é pública por design. Toda tabela
  do schema `public` exposta sem RLS vira leitura/escrita aberta.

Consequência: aplicar deny-all nunca quebra o app; a ausência dela abre o banco.

## 2. Regra obrigatória para migrations com `CREATE TABLE`

Toda migration que cria tabela **precisa** habilitar RLS no mesmo arquivo, com a policy
deny-all da convenção do repo:

```sql
CREATE TABLE IF NOT EXISTS "MinhaTabela" ( ... );

ALTER TABLE "MinhaTabela" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_postgrest_minhatabela" ON "MinhaTabela";
CREATE POLICY "deny_postgrest_minhatabela" ON "MinhaTabela"
  FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
```

Regras:

1. Idempotente sempre: `IF NOT EXISTS`, `DROP POLICY IF EXISTS` antes de `CREATE POLICY`.
2. Nome da policy = `deny_postgrest_` + nome da tabela em **minúsculas**.
3. Só amplie o acesso (`USING` real, por tenant) se houver um caminho PostgREST documentado;
   hoje **não há** nenhum na web nem no app mobile (oauth e dados clínicos passam por Prisma).
4. Tabelas com segredo (`patient_google_calendar_account.access_token/refresh_token`) devem
   permanecer deny-all até existir requisito explícito.
5. Nunca `ALTER TABLE ... DISABLE ROW LEVEL SECURITY` em tabela com dados.

O teste `tests/unit/rls-migrations.test.ts` falha o CI se uma migration nova (a partir de
`20261209`) criar tabela sem RLS. Ele também aceita policy explícita no mesmo arquivo ou RLS
habilitada anteriormente.

## 3. Catch-all (rede de segurança)

| Migration | Função |
|---|---|
| `20260726180000_rls_intrauser_and_catch_all` | catch-all + `IntraUser` |
| `20261209000000_rls_catch_all_nov_2026` | catch-all de nov/2026 (ver abaixo) |

Bloco usado (idempotente, roda em qualquer tabela sem RLS na hora que a migration aplica):

```sql
DO $do$
DECLARE r record; p text;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
    p := 'deny_postgrest_' || lower(r.tablename);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p, r.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      p, r.tablename);
  END LOOP;
END $do$;
```

Para conferir em produção (SQL Editor, somente leitura — **deve retornar vazio**):

```sql
SELECT relname
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
ORDER BY relname;
```

### Objetos PostGIS sem RLS (aceito — owner `supabase_admin`)

O Supabase Security Advisor acusa `public.spatial_ref_sys` (e, como views, `public.geography_columns`
e `public.geometry_columns`) por não terem RLS. Isso é **esperado e aceito**:

| Objeto | Tipo | Conteúdo | Escrita via PostgREST? |
|---|---|---|---|
| `spatial_ref_sys` | tabela | catálogo público EPSG (8.500 SRIDs) | não (`anon` só tem `SELECT`) |
| `geography_columns` | view PostGIS | metadados (coluna `location`, tipo `Point`, SRID 4326) | não (view de catálogo) |
| `geometry_columns` | view PostGIS | vazia | não (view de catálogo) |

- São objetos da extensão `postgis` cujo owner é `supabase_admin`; o role do projeto (`postgres`)
  não pode `ENABLE ROW LEVEL SECURITY` (`must be owner of table spatial_ref_sys`) nem `REVOKE`
  dos grants do `PUBLIC` (no-op silencioso).
- Não contêm dados de pacientes — apenas catálogo geográfico público.
- O app usa PostGIS via Prisma (role `postgres`); o caminho PostgREST/anon não é usado para
  tabelas (apenas storage).
- Ação: **não aplicar RLS**; se o Advisor sinalizar, marcar como aceito. Se o Supabase algum dia
  permitir alterar via `supabase_admin`, o SQL seria `REVOKE SELECT ON public.<objeto> FROM PUBLIC`
  para os três.

## 4. Inventário (dez/2026)

O `schema.prisma` tem 73 tabelas. As que entraram **sem RLS** na própria migration e são
cobertas pelo catch-all de nov/2026:

| Origem | Tabelas |
|---|---|
| Agenda/marketplace | `ServiceSpace`, `YieldOfferWindow`, `YieldRule`, `ScheduleSlot`, `ProfessionalProfile`, `ProfessionalSpecialty`, `Specialty` |
| Vínculo profissional↔paciente | `ProfessionalPatientLink`, `ProfessionalMapInvite`, `PendingAction`, `SharedHealthUpdate` |
| Google Calendar (tokens) | `patient_google_calendar_account` |
| WhatsApp | `WhatsAppIdentity`, `WhatsAppLinkCode`, `ChannelInboundMessage` |
| B2C / cuidado | `CareScheduleItem`, `HealthProfileMember`, `HealthProfile`, `HealthShareGrant`, `HealthTask`, `PatientConsent` |
| Jobs / observabilidade | `EvolutionAudioDailyRun`, `FinanceDailyRun`, `push_notification_delivery`, `push_subscription`, `user_access_session` |
| CRM | `crm_*` (7 tabelas) |
| Marketing | `MarketingPost`, `MarketingAsset`, `InstagramConnection` |
| Outras | `ClinicalSummary`, `FiscalIssuerProfile`, `PatientHealthChat*`, `patient_chat_*`, `clinical_recommendations_cache`, `CollaboratorPayout`, `Showcase*` |

O catch-all cobre **qualquer** tabela sem RLS no momento da migration — inclusive as que não
estavam na lista acima.

## 5. Ação manual / pós-deploy

1. Deploy da Vercel aplica a migration (`prisma migrate deploy` no `buildCommand`).
2. Rodar a consulta da seção 3 no SQL Editor: resultado **vazio**.
3. "Rerun linter" no Supabase Security Advisor: zero erros de RLS.
4. Smoke do app (Prisma): login, listar pacientes, abrir evolução, agenda, finanças.

## 6. Pendências relacionadas (fora desta entrega)

- **Criptografar** `patient_google_calendar_account.access_token/refresh_token` em repouso
  (reaproveitar `src/lib/fiscal/secrets-crypto.ts`), com backfill e leitura compatível com
  valores antigos. A RLS fecha o PostgREST, mas não protege um dump do banco.
- **`_prisma_migrations`**: bloqueada pelo catch-all a partir da migration de jul/2026; conferir
  com a consulta acima.
- **`User`**: a policy `user_update_own` (update da linha inteira via PostgREST) foi sinalizada
  como P0 no doc de junho; reavaliar à luz do uso atual (nenhum caminho usa PostgREST).
- **`FORCE ROW LEVEL SECURITY` + role runtime** sem ownership: projeto maior (defesa em
  profundidade contra bug de filtro no Prisma). Registrar no roadmap.
