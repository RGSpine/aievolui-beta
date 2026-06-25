# Troubleshooting — Conexão com banco de dados Supabase

## Erro: "Can't reach database server at aws-*-*.pooler.supabase.com:6543"

### Causas comuns

1. **Projeto pausado** — Planos gratuitos pausam após ~7 dias de inatividade.
   - Acesse o Supabase Dashboard e clique em "Restore project" se estiver pausado.

2. **Connection string desatualizada** — Senha rotacionada ou projeto recriado.
   - Copie novamente em **Settings** > **Database** > **Connection string** (Use pooler).

3. **Porta 6543 vs 5432** — O pooler na porta 6543 (Transaction mode) às vezes falha em alguns ambientes.
   - Teste com a porta **5432** (Session pooler) no `DATABASE_URL`.

### Configuração recomendada para `.env`

```env
# Session pooler (porta 5432) — estável para app e migrations no WSL
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres?sslmode=require&connect_timeout=30"

# Migrations (Prisma CLI): Session pooler :5432 com o mesmo usuário postgres.[ref]
# Alternativa: host direto db.[PROJECT_REF].supabase.co:5432 com usuário postgres
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres?sslmode=require&connect_timeout=60"
```

Ou, se preferir Transaction pooler (porta 6543):

```env
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require&connect_timeout=30"
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres?sslmode=require&connect_timeout=60"
```

### Timeout no pool de conexões (`connection_limit=5`, `Timed out fetching a new connection`)

Em desenvolvimento com Next.js + Supabase, várias instâncias do servidor podem abrir conexões em paralelo e esgotar o pool.

O `src/lib/prisma.ts` aplica automaticamente (se ausentes na URL):

- `connection_limit=1`
- `pool_timeout=30`
- `connect_timeout=30`
- `pgbouncer=true` (quando a porta é 6543)

Se o erro persistir, prefira o **Session pooler (porta 5432)** no `DATABASE_URL` (ver bloco acima) e reinicie o `npm run dev`.

### Comandos do projeto

```bash
# Corrige sslmode/timeouts no .env (sem mudar senha)
npm run db:patch-env

# Migrate com URLs normalizadas (evita P1001 intermitente no WSL)
npm run db:migrate:status
```

### Outros

- **Caracteres especiais na senha**: codifique em URL (ex: `$` → `%24`).
- **Timeout**: adicione `?connect_timeout=30` à URL.
- **Rede/WSL2**: teste `ping aws-1-us-east-2.pooler.supabase.com` ou tente em outra rede.
