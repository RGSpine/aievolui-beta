# Prisma: drift e recuperação de migrations

## O que é drift?

Quando o Prisma avisa **"Drift detected"** ou falha com **P3018** / `42P07` / `42701`, o estado real do banco não bate com o histórico em `_prisma_migrations`. Causas comuns:

- `prisma db push` no mesmo banco que depois recebe `migrate deploy`
- SQL manual no Supabase
- Migração interrompida no meio (timeout, rede)

## Não use `prisma migrate reset` em produção

O comando **`prisma migrate reset`** apaga todos os dados. Use só em banco de desenvolvimento vazio.

## Fluxo recomendado no dia a dia

| Ambiente | Comando |
|----------|---------|
| Produção / Supabase compartilhado | `npx prisma migrate deploy` |
| Dev local (schema novo) | `npx prisma migrate dev` |
| Só alinhar schema sem histórico | `npx prisma db push` (evitar misturar com deploy no **mesmo** banco) |

## Erro P3009 — migração em estado falho

```text
migrate found failed migrations in the target database
```

A migração começou mas o SQL falhou (ex.: tabela/coluna já existe).

### 1. Confirmar que o schema já está correto

No SQL Editor do Supabase ou via `prisma studio`, verifique se tabelas/colunas da migração **já existem**.

### 2. Marcar como aplicada (baselining)

Se o objeto **já existe** e bate com `schema.prisma`:

```bash
npx prisma migrate resolve --applied NOME_DA_MIGRACAO
npx prisma migrate deploy
```

Exemplo:

```bash
npx prisma migrate resolve --applied 20260509120000_office_finance_async_job
npx prisma migrate deploy
```

### 3. Se o SQL ainda não rodou — corrigir e repetir

```bash
npx prisma migrate resolve --rolled-back NOME_DA_MIGRACAO
# edite migration.sql (ou use versão idempotente no repositório)
npx prisma migrate deploy
```

## Migrações idempotentes no repositório

Estas migrações usam `IF NOT EXISTS` / blocos `DO` para não falhar se o schema já foi criado via `db push`:

- `20260509120000_office_finance_async_job`
- `20260522134416_appointment`

Se você **editar** um `migration.sql` já aplicado em produção, atualize o checksum:

```bash
npx tsx scripts/sync-migration-checksums.ts 20260509120000_office_finance_async_job 20260522134416_appointment
npx prisma migrate deploy
```

## Aplicar só uma tabela sem histórico (legado)

Para criar apenas o que falta, sem mexer em `_prisma_migrations`:

```bash
npx prisma db push
npx prisma generate
```

Depois alinhe o histórico com `migrate resolve --applied` nas migrações equivalentes, ou documente o drift para a equipa.

## Limpar tentativas falhas duplicadas

Após `migrate resolve`, o Supabase pode manter linhas antigas com `finished_at` NULL. Remova órfãos (mantém o registro concluído):

```bash
npx tsx scripts/repair-prisma-migration-history.ts
```

## Verificar saúde

```bash
npx prisma migrate status
npx prisma migrate deploy
```

Deve terminar com: **Database schema is up to date!**
