# Revisão de Row Level Security (RLS) — Junho/2026

**Data:** 2026-06-12
**Escopo:** item de backlog "Revisar RLS Postgres" (`docs/MULTI-PLATFORM-ROADMAP.md`, Pós-Fase 0).
**Método:** análise estática de `prisma/schema.prisma`, `prisma/migrations/` e docs de segurança existentes. **Nenhum SQL foi executado contra o banco.** O estado real de produção deve ser confirmado com `docs/audit-rls.sql` (ver checklist no fim).

---

## 1. Estado atual (conforme migrations)

A situação evoluiu muito desde `docs/SECURITY-ASSESSMENT-RLS.md` (que registrava zero RLS). Hoje **todas as 22 tabelas do `schema.prisma` têm RLS habilitado nas migrations**, em dois níveis:

### 1.1 Tabelas com policies tenant-aware (CRUD por dono via `auth.uid()` → `User.auth_user_id`)

Aplicadas em `20260330000000_enable_rls_policies` e `20260402120000_user_cid_profile_label`:

| Tabela | Policies | Critério |
|---|---|---|
| `Patient` | SELECT/INSERT/UPDATE/DELETE | `userId` → `User.auth_user_id = auth.uid()` |
| `Evolution` | SELECT/INSERT/UPDATE/DELETE | via `Patient.userId` → `User.auth_user_id` |
| `PatientMetric` | SELECT/INSERT/UPDATE/DELETE | via `Patient` (idem) |
| `PatientExam` | SELECT/INSERT/UPDATE/DELETE | via `Patient` (idem) |
| `User` | SELECT/UPDATE (sem INSERT/DELETE) | `auth_user_id = auth.uid()` |
| `UserCidProfileLabel` | SELECT/INSERT/UPDATE/DELETE | `userId` → `User.auth_user_id` |

### 1.2 Tabelas com deny-by-default (`USING (false) WITH CHECK (false)` — bloqueio total via PostgREST)

Aplicadas em `20260522180000_rls_deny_unprotected_tables` e nas migrations das tabelas criadas depois:

| Tabela | Migration |
|---|---|
| `Appointment`, `EvolutionProcessingJob`, `OfficeFinanceExtractionJob`, `UserGoal`, `UserDocumentTemplate`, `RemarketingContact`, `ProfessionalService`, `PatientServicePurchase`, `PatientServiceSession`, `SessionConsumptionEvent`, `FinancialTransaction`, `Account`, `Session`, `VerificationToken` | `20260522180000_rls_deny_unprotected_tables` |
| `RecurringExpense` | `20260607210000_finance_agent_recurring_expense` |
| `FinanceAgentJob` | `20260608120000_finance_agent_async_job` |

As tabelas novas do ciclo recente (**agenda/`Appointment`**, **finanças** — `ProfessionalService`, `PatientServicePurchase`, `PatientServiceSession`, `SessionConsumptionEvent`, `FinancialTransaction`, `RecurringExpense` — e **jobs assíncronos**) estão todas cobertas. Não existe model `GeneratedDocument`/`ClinicFinance` no schema: documentos gerados (recibos, laudos etc.) são montados em memória/PDF e os modelos de referência ficam em `UserDocumentTemplate` (deny-all aplicado).

Há ainda um stub de `auth.uid()` (`20260327200000_auth_stub_for_rls`) que garante que as migrations rodam em shadow DB/Postgres local sem Supabase Auth.

### 1.3 Como o app conecta

- `DATABASE_URL`/`DIRECT_URL` usam a role **`postgres`** via pooler do Supabase. No Supabase, `postgres` **não** é superuser nem tem o atributo `BYPASSRLS`, mas é **owner das tabelas** criadas pelas migrations — e owners ignoram RLS, exceto se `FORCE ROW LEVEL SECURITY` for definido (não é, em nenhuma migration).
- **Efeito prático:** Prisma (Server Actions web e API v1 via `src/server/services/`) não é afetado pelas policies. RLS hoje protege exclusivamente o caminho **PostgREST/Realtime** (anon/authenticated keys). O isolamento de tenant no caminho Prisma depende 100% dos filtros `userId` na aplicação.

---

## 2. Risco real (modelo de ameaça PostgREST)

O PostgREST do Supabase expõe por padrão todas as tabelas do schema `public` para quem tiver a **anon key** (que é pública por design — vai no bundle do browser se algum dia for usada). Cenários:

| Cenário | Resultado com o estado atual |
|---|---|
| Anon key + tabela com deny-all | Bloqueado ✅ |
| Anon key + `Patient`/`Evolution`/etc. (tenant-aware) | Bloqueado (sem JWT, `auth.uid()` é NULL) ✅ |
| JWT authenticated (Supabase Auth) + tabelas tenant-aware | Acesso só às próprias linhas ✅ — **exceto o achado 2.1** |
| Acesso direto ao Postgres com credencial `postgres` vazada | RLS irrelevante (owner bypass) — mitigação é gestão de secret, não RLS |

### 2.1 ⚠️ Achado principal: auto-escalação via `user_update_own` (P0)

A policy de UPDATE em `User` (migration `20260330`) permite que o usuário atualize **a própria linha inteira**:

```sql
CREATE POLICY "user_update_own" ON "User"
  FOR UPDATE
  USING (auth_user_id = auth.uid()::text);
```

Como o Supabase concede por padrão `UPDATE` em todas as colunas para a role `authenticated`, um usuário autenticado no Supabase Auth (o app sincroniza `auth_user_id` no login) pode, via REST API com a anon key + seu JWT, fazer `PATCH /rest/v1/User?auth_user_id=eq.<seu-uuid>` e alterar:

- `plan` → `'PREMIUM'`, `planInterval`, `currentPeriodEnd` (**bypass de billing**)
- `role` → `'ADMIN'` (**escalação de privilégio**)
- `isBlocked` → `false`, `isInfluencer` → `true`
- `evolutionCount`/`patientCount` → `0` (**bypass de limites de plano**)
- `stripeCustomerId`/`stripeSubscriptionId` (corrupção de billing)

A ausência de `WITH CHECK` não é o problema central (o Postgres reutiliza o `USING` para a linha nova), mas a falta de **restrição de colunas** é. O `SELECT` próprio também expõe os IDs Stripe ao próprio usuário — menos grave, mas desnecessário.

### 2.2 ⚠️ `_prisma_migrations` exposta (P1)

A tabela `_prisma_migrations` (criada pelo Prisma, fora do schema declarativo) está no schema `public`, sem RLS, e herda os grants default do Supabase para `anon`/`authenticated`. Resultado provável: **legível e gravável via anon key** — vazamento do histórico de schema e, pior, possibilidade de corromper o controle de migrations. Confirmar com o audit e bloquear.

### 2.3 ⚠️ Tabelas legadas fora do Prisma (P0 — verificação)

`docs/SUPABASE-SECURITY-ERRORS-INTERPRETATION.md` registra que o Security Advisor apontou `tenants`, `patients`, `appointments`, `interaction_logs` **sem RLS** — tabelas que não existem no `schema.prisma` (resíduo de template/projeto anterior). Existe script de remediação (`docs/remediate-rls-security-advisor.sql`), mas **não há evidência no repositório de que foi aplicado**. Se existirem em produção sem RLS, são legíveis com a anon key — e `patients` pode conter dados clínicos reais de alguma carga antiga.

### 2.4 Riscos adjacentes (anotados, fora do escopo estrito de RLS)

- **Bucket `images` público** (`docs/setup-storage-images-bucket.sql`): gráficos de métricas de pacientes ficam legíveis por qualquer pessoa com o URL. Mitigado apenas pela aleatoriedade do path. Considerar signed URLs com expiração (P2).
- **`Patient.userId` é nullable**: linhas órfãs ficam invisíveis para as policies tenant-aware (direção segura), mas indicam dado sem dono — vale auditoria de dados.

---

## 3. Gap analysis vs `docs/RLS-TENANT-POLICIES.md`

| Proposto no doc | Estado real | Gap |
|---|---|---|
| Policies tenant-aware em `Patient` (4 operações, via `auth_user_id`) | ✅ Aplicado (`20260330`) | Nenhum — **doc desatualizado** (afirma que só há "bloqueio geral") |
| Policies tenant-aware em `Evolution` (via `Patient.userId`) | ✅ Aplicado (`20260330`) | Idem |
| Coluna `auth_user_id` sincronizada no login | ✅ Implementado | — |
| (não previsto) `PatientMetric`, `PatientExam`, `UserCidProfileLabel` tenant-aware | ✅ Aplicado | Doc não menciona — atualizar |
| (não previsto) deny-all nas demais 16 tabelas | ✅ Aplicado (`20260522`+) | Doc não menciona — atualizar |
| Tenant-aware para `Appointment`, finanças, jobs | ❌ Apenas deny-all | **Gap intencional e aceitável hoje** (app não usa PostgREST). Vira requisito se a Fase 1/2 do roadmap multi-plataforma adotar acesso direto Supabase no cliente |
| Restrição de colunas em `User` | ❌ Não previsto nem aplicado | **Gap real** — ver 2.1 |
| `_prisma_migrations` | ❌ Não coberto | **Gap real** — ver 2.2 |
| Guarda automática p/ tabelas futuras | ❌ Processo manual | O padrão "deny na própria migration" foi seguido em `RecurringExpense`/`FinanceAgentJob`, mas nada garante que a próxima tabela siga |

**Docs desatualizados:** `SECURITY-ASSESSMENT-RLS.md` (nota de topo diz "falta aplicar políticas tenant-aware" — já existem) e `RLS-TENANT-POLICIES.md` (diz que `Patient`/`Evolution` têm só bloqueio geral). Atualizar ambos após esta revisão.

---

## 4. Recomendações priorizadas (SQL pronto — **não aplicado**)

### P0-1 — Restringir UPDATE/SELECT de `User` via PostgREST

Como o app **não usa PostgREST hoje**, a opção mais segura é igualar `User` às demais (deny-all) até existir caso de uso real:

```sql
-- Opção A (recomendada hoje): deny-all em "User", como nas demais tabelas
DROP POLICY IF EXISTS "user_select_own" ON "User";
DROP POLICY IF EXISTS "user_update_own" ON "User";
DROP POLICY IF EXISTS "deny_postgrest_user" ON "User";
CREATE POLICY "deny_postgrest_user" ON "User"
  FOR ALL USING (false) WITH CHECK (false);
```

Se quiser manter o acesso "ler/editar o próprio perfil" para uso futuro via REST, usar a Opção B — manter as policies, mas cortar privilégios de coluna:

```sql
-- Opção B: manter tenant-aware, mas só em colunas de perfil
DROP POLICY IF EXISTS "user_update_own" ON "User";
CREATE POLICY "user_update_own" ON "User"
  FOR UPDATE
  USING (auth_user_id = auth.uid()::text)
  WITH CHECK (auth_user_id = auth.uid()::text);

REVOKE UPDATE ON "User" FROM anon, authenticated;
GRANT UPDATE (name, image, "avatarUrl", phone, profession,
              "councilType", "councilNumber", "officeAddress", "clinicLogoUrl")
  ON "User" TO authenticated;

REVOKE SELECT ON "User" FROM anon;
-- opcional: restringir SELECT de colunas de billing também
```

### P0-2 — Auditar produção e remediar tabelas legadas

1. Rodar `docs/audit-rls.sql` no SQL Editor do Supabase (somente leitura) e comparar com a seção 1 deste doc.
2. Se `tenants`, `patients`, `appointments`, `interaction_logs` existirem: confirmar que não contêm dados reais e **dropar** (preferível) ou aplicar `docs/remediate-rls-security-advisor.sql` (deny-all).

```sql
-- Após confirmar que são resíduo sem dados relevantes:
DROP TABLE IF EXISTS public.interaction_logs;
DROP TABLE IF EXISTS public.appointments;  -- cuidado: NÃO é "Appointment" (Prisma)
DROP TABLE IF EXISTS public.tenants;
DROP TABLE IF EXISTS public.patients;      -- cuidado: NÃO é "Patient" (Prisma)
```

### P0-3 — Bloquear `_prisma_migrations`

```sql
ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_postgrest_prisma_migrations" ON public._prisma_migrations;
CREATE POLICY "deny_postgrest_prisma_migrations" ON public._prisma_migrations
  FOR ALL USING (false) WITH CHECK (false);
-- Defesa extra (independe de RLS):
REVOKE ALL ON public._prisma_migrations FROM anon, authenticated;
```

> Nota: o Prisma Migrate conecta como `postgres` (owner) — não é afetado.

### P1-1 — Guarda catch-all re-executável (tabelas futuras)

Rodar periodicamente (ou como migration recorrente) um bloco que aplica deny-all a **qualquer** tabela do `public` sem RLS:

```sql
DO $do$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND rowsecurity = false
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (false) WITH CHECK (false)',
      'deny_postgrest_' || lower(r.tablename), r.tablename
    );
  END LOOP;
END $do$;
```

Complemento de processo: check no CI/code review de que toda migration com `CREATE TABLE` contém `ENABLE ROW LEVEL SECURITY` + policy (grep simples no diff de `prisma/migrations/`).

### P1-2 — Cortar grants default do PostgREST (opção "cinto e suspensório")

Como nenhum caminho do app usa a REST API do Supabase com anon/authenticated em tabelas (`SUPABASE_SERVICE_ROLE_KEY` é usado só no servidor; Storage tem policies próprias), é possível revogar tudo:

```sql
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
```

⚠️ Trade-off: precisa ser revertido coluna a coluna se a Fase 1/2 do roadmap adotar PostgREST/Realtime no cliente. Aplicar só se o time aceitar esse custo; caso contrário, o deny-all por policy (já vigente) é suficiente.

### P1-3 — Atualizar documentação

- `docs/RLS-TENANT-POLICIES.md`: marcar Patient/Evolution como **aplicado**; listar cobertura atual completa.
- `docs/SECURITY-ASSESSMENT-RLS.md`: atualizar a nota de topo apontando para este documento.

### P2-1 — Tenant-aware para Appointment/finanças (quando PostgREST for usado)

Pré-requisito da Fase mobile se ela falar direto com Supabase. Modelo (mesmo padrão de `Patient`):

```sql
-- Exemplo: Appointment (coluna professional_user_id → User.id)
DROP POLICY IF EXISTS "deny_postgrest_appointment" ON "Appointment";
CREATE POLICY "appointment_select_own" ON "Appointment"
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM "User" u
            WHERE u.id = "Appointment"."professional_user_id"
              AND u.auth_user_id = auth.uid()::text));
-- repetir para INSERT (WITH CHECK), UPDATE e DELETE; idem para
-- ProfessionalService, FinancialTransaction, RecurringExpense etc.
```

> Conferir o nome real da coluna de tenant de cada tabela (ex.: `professional_user_id` em `Appointment`, `user_id` nas tabelas financeiras vs `"userId"` em `Patient`) na migration correspondente antes de aplicar.

### P2-2 — `FORCE ROW LEVEL SECURITY` + role dedicada para o app (longo prazo)

Hoje o Prisma conecta como owner e bypassa RLS — qualquer bug de filtro `userId` numa Server Action vaza dados entre tenants sem rede de proteção. Defesa em profundidade real exigiria:

1. Criar role `app_runtime` sem ownership (`NOBYPASSRLS`), com grants mínimos.
2. `ALTER TABLE ... FORCE ROW LEVEL SECURITY` nas tabelas clínicas.
3. Propagar o tenant por `SET LOCAL`/claim de sessão (ex.: extensão do Prisma com `$transaction` + `set_config('request.jwt.claim.sub', ...)`).

É um projeto em si (impacta pooling/PgBouncer e todas as queries); registrar no roadmap, não aplicar agora.

### P2-3 — Bucket `images` com signed URLs

Substituir leitura pública por URLs assinadas com expiração no fluxo de partilha de gráficos (`/api/patients/.../metrics/share`).

---

## 5. Checklist de aplicação segura (sem derrubar produção)

Princípio tranquilizador: **nenhum SQL acima afeta o caminho Prisma** (owner bypass), exceto P1-2 (revoke de grants, que também não afeta Prisma, mas é o mais difícil de reverter) e P2-2. O risco de regressão no app web/API v1 é essencialmente zero para P0-1/P0-3/P1-1.

1. **Snapshot de auditoria (antes):** rodar `docs/audit-rls.sql` e salvar o resultado (tabela × RLS × policies).
2. **Backup:** confirmar PITR/backup recente no painel Supabase antes de qualquer `DROP TABLE` (P0-2).
3. **Aplicar em staging primeiro** (se houver projeto Supabase de staging; senão, validar num branch database do Supabase).
4. **Ordem sugerida:** P0-3 → P0-1 → P0-2 (drops por último, após inspecionar conteúdo das tabelas legadas com `SELECT count(*)`).
5. **Testes pós-aplicação:**
   - Smoke test do app: login, listar pacientes, criar evolução, agenda, finanças (caminho Prisma intacto).
   - Teste negativo PostgREST: `curl 'https://<proj>.supabase.co/rest/v1/User?select=*' -H "apikey: <ANON_KEY>"` → deve retornar `[]` ou erro de permissão; repetir para `Patient`, `_prisma_migrations` e uma tabela financeira.
   - Teste com JWT authenticated (se Opção B do P0-1): tentar `PATCH` em `plan` → deve falhar; `PATCH` em `phone` → deve passar.
6. **Security Advisor:** "Rerun linter" no painel Supabase — zero erros de RLS esperados.
7. **Snapshot de auditoria (depois):** rodar `audit-rls.sql` de novo e anexar ao registro de compliance (LGPD).
8. **Registrar como migration Prisma** (não só SQL Editor): criar migration vazia (`prisma migrate dev --create-only`) com o SQL aplicado, usando os padrões idempotentes (`DROP POLICY IF EXISTS`) já adotados no repo, e `prisma migrate resolve --applied` se aplicado manualmente antes — evita drift (ver `docs/PRISMA-MIGRATE-DRIFT.md`).
9. **Rollback:** policies são reversíveis com `DROP POLICY` + `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`; grants revogados (P1-2) são reversíveis com `GRANT`, mas documentar o estado anterior antes de revogar.

---

*Relatório gerado na revisão de junho/2026. Documentos relacionados: `SECURITY-ASSESSMENT-RLS.md` (snapshot histórico), `RLS-TENANT-POLICIES.md` (a atualizar), `SUPABASE-SECURITY-ERRORS-INTERPRETATION.md`, `audit-rls.sql`, `remediate-rls-security-advisor.sql`.*
