# Interpretação dos erros do Security Advisor (Supabase)

> ⚠️ **Nota:** as tabelas `tenants`, `appointments` e `interaction_logs` citadas pelo Security Advisor **não fazem parte do `schema.prisma` atual** do AI.Evolui (apenas `Patient`/`patients` existe, como model `Patient`). Provavelmente são resíduos de um template Supabase ou outro projeto no mesmo banco — antes de aplicar qualquer SQL, confirmar no Table Editor se elas existem; se não existirem, ignorar o aviso ou remover as tabelas ociosas. Para tabelas reais do app (`Patient`, `Evolution`), o estado atual de RLS está descrito em `docs/RLS-TENANT-POLICIES.md` e no roadmap.

## Resumo do JSON

O Security Advisor reportou **6 erros** em **4 tabelas** do schema `public`:

| # | Tipo | Tabela | Descrição |
|---|------|--------|-----------|
| 1 | **RLS Disabled in Public** | `public.tenants` | RLS não está ativado; tabela exposta ao PostgREST. |
| 2 | **RLS Disabled in Public** | `public.patients` | RLS não está ativado; tabela exposta ao PostgREST. |
| 3 | **RLS Disabled in Public** | `public.appointments` | RLS não está ativado; tabela exposta ao PostgREST. |
| 4 | **RLS Disabled in Public** | `public.interaction_logs` | RLS não está ativado; tabela exposta ao PostgREST. |
| 5 | **Sensitive Columns Exposed** | `public.appointments` | Tabela sem RLS expõe coluna sensível `patient_id`. |
| 6 | **Sensitive Columns Exposed** | `public.interaction_logs` | Tabela sem RLS expõe coluna sensível `patient_id`. |

---

## Não foi “teste de RLS”

O aviso **não é efeito de um teste de RLS**. O Security Advisor está dizendo que:

- RLS **nunca foi ativado** nessas tabelas.
- Elas estão no schema `public`, que o PostgREST da Supabase expõe por padrão.
- Sem RLS, qualquer cliente que use a **anon key** (ou authenticated) pode acessar todos os dados dessas tabelas via API REST do Supabase.

Ou seja: a ferramenta está apontando uma **configuração faltante** (RLS desligado), não um problema causado por um teste.

---

## Sobre as tabelas

- No **Prisma** do AI.Evolui aparecem: `User`, `Account`, `Session`, `VerificationToken`, `Patient`, `Evolution`, `UserGoal`.
- O linter citou: **tenants**, **patients**, **appointments**, **interaction_logs**.

Implicações:

- **patients** – provavelmente a tabela de pacientes do app (no Prisma o model é `Patient`; no Postgres o nome pode ser `"Patient"` ou `patients` conforme criação).
- **tenants**, **appointments**, **interaction_logs** – **não** existem no `schema.prisma` atual. Podem ser de outro projeto, de um template Supabase ou de migrations manuais. Vale confirmar no Supabase (Table Editor) se essas tabelas existem e se o app as usa.

Se alguma tabela do script **não existir** no seu projeto, remova ou comente o bloco correspondente no SQL antes de rodar.

---

## O que fazer

1. Rodar o script SQL de correção (próximo arquivo) no **SQL Editor** do Supabase.
2. O script:
   - ativa RLS nas quatro tabelas citadas e
   - cria uma policy que **bloqueia acesso via API** (anon/authenticated) a essas tabelas.
3. O app continua acessando o banco via **Prisma** (connection string com role que faz bypass de RLS, ex.: `postgres`), então não é impactado por essa policy.
4. Depois de aplicar, use **“Rerun linter”** no Security Advisor para os erros sumirem (desde que as tabelas existam).

Documentação Supabase usada nos links do JSON:

- [RLS Disabled in Public](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public)
- [Sensitive Columns Exposed](https://supabase.com/docs/guides/database/database-linter?lint=0023_sensitive_columns_exposed)
