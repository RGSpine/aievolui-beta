# Security Assessment — Row Level Security (RLS) — AI.Evolui

**Data:** 2026  
**Escopo:** Isolamento multi-tenant (HIPAA/LGPD) via RLS no PostgreSQL/Supabase.

> ℹ️ **Snapshot de auditoria — preservado para LGPD/compliance.**
>
> Este documento registra o estado do RLS **no momento da auditoria** (sem RLS nas migrações Prisma). **Não reflete o estado atual.** Hoje:
> - RLS está **habilitado** com bloqueio geral em `Patient` e `Evolution`.
> - Coluna `auth_user_id` em `User` está implementada e sincronizada no login.
> - Falta aplicar políticas **tenant-aware** para PostgREST/Realtime — ver `docs/RLS-TENANT-POLICIES.md`.
>
> Para o estado atual e próximos passos, consultar `docs/SECURITY-AND-SCALABILITY-ROADMAP.md` (checklist) e `docs/RLS-TENANT-POLICIES.md`.

---

## TAREFA 1 — Análise estática (migrações)

### Fonte analisada

- **Prisma migrations:** `prisma/migrations/` (4 arquivos SQL)
- **Conteúdo:** Apenas `CREATE TABLE`, `ALTER TABLE`, índices e FKs. **Nenhum** comando de RLS.

### Resultado da análise

| Verificação | Status | Detalhe |
|-------------|--------|---------|
| **1. Ativação RLS** | ❌ **Não encontrado** | Nenhum arquivo contém `ENABLE ROW LEVEL SECURITY` ou `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. |
| **2. Policies de leitura (SELECT)** | ❌ **Não encontrado** | Nenhum `CREATE POLICY` com `USING (auth.uid() = user_id)` (ou equivalente). |
| **3. Policies de escrita (INSERT/UPDATE)** | ❌ **Não encontrado** | Nenhum `WITH CHECK (auth.uid() = user_id)`. |
| **4. Service role / anon** | ⚠️ **Não aplicável** | Sem RLS definido, não há policies para bloquear `anon`/`authenticated`. |

### Conclusão (migrações)

**O isolamento entre tenants hoje não é garantido por RLS no banco.** As migrações Prisma não definem RLS; a separação de dados depende apenas da aplicação (ex.: `getAuthenticatedUser()` e filtros por `userId` no Prisma). Qualquer acesso direto ao banco (credenciais vazadas, outro vetor) ou bug na aplicação pode quebrar o isolamento.

---

## TAREFA 2 — Script SQL de auditoria

O script está no arquivo **`docs/audit-rls.sql`**. No Supabase: **Dashboard → SQL Editor → New query** → cole o conteúdo de `audit-rls.sql` → Run.

O script:
- Lista todas as tabelas do schema `public` com coluna **RLS** (`enabled` / `disabled`).
- Mostra o **nome e a definição** das policies ativas (USING e WITH CHECK) por tabela.
- Inclui um resumo com contagem de tabelas com RLS ligado/desligado.
- Inclui uma query alternativa que lista cada policy em uma linha (Tabela, Policy, Comando, USING, WITH CHECK).

---

## TAREFA 3 — Análise de risco (threat modeling)

Tabelas críticas derivadas do `schema.prisma` e impacto se **RLS estiver desligado** (ou inexistente):

| Tabela | Dados sensíveis | Risco se RLS desligado/ausente | Severidade |
|--------|------------------|---------------------------------|------------|
| **Patient** | Nome, idade, diagnóstico, histórico, resumo clínico | Vazamento de prontuário entre usuários; listagem de todos os pacientes da base | **Crítica** |
| **Evolution** | Conteúdo da evolução, PDF, metadados clínicos, tags | Acesso a evoluções de outros profissionais; vazamento de dados clínicos (LGPD/HIPAA) | **Crítica** |
| **User** | Nome, email, telefone, profissão, conselho, endereço | Vazamento de dados cadastrais e PII de todos os usuários | **Alta** |
| **UserGoal** | Metas de atendimento por usuário | Exposição de metas (volume de atendimentos) por tenant | **Média** |
| **Account** | Tokens OAuth (refresh, access, id_token) | Comprometimento de contas vinculadas (ex.: Google) | **Alta** |
| **Session** | sessionToken, userId, expires | Hi-jack de sessões; impersonation | **Alta** |
| **VerificationToken** | Tokens de verificação/recuperação | Uso indevido de tokens; bypass de fluxos de auth | **Média** |

**Recomendações prioritárias**

1. **Habilitar RLS** em todas as tabelas sensíveis (ao menos `Patient`, `Evolution`, `User`, `UserGoal`; considerar `Account` e `Session` se acessados via Postgres).
2. **Definir policies** por operação (SELECT, INSERT, UPDATE, DELETE) atadas ao tenant, por exemplo:
   - Em tabelas com `userId`: `USING (auth.uid()::text = "userId")` e `WITH CHECK (auth.uid()::text = "userId")` (se `User.id` for igual ao `auth.uid()` do Supabase), **ou** usar uma coluna explícita `auth_uid` na tabela `User` e fazer o join nas policies.
3. **Garantir** que o backend use sempre a **service role** ou uma role com bypass RLS apenas onde for estritamente necessário, e que o cliente (browser) use a **anon key** com RLS ativo.
4. **Re-auditar** após implementar RLS, rodando novamente o script de auditoria e testes de isolamento (um usuário não pode ler/escrever linhas de outro).

---

*Documento gerado como parte do Security Assessment do projeto AI.Evolui.*
