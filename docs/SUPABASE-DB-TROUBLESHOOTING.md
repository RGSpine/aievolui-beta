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
# Session pooler (porta 5432) — mais estável para WSL2/Linux
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres"

# Direct para migrations (usa a mesma porta 5432)
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres"
```

Ou, se preferir Transaction pooler (porta 6543):

```env
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-1-us-east-2.pooler.supabase.com:5432/postgres"
```

### Outros

- **Caracteres especiais na senha**: codifique em URL (ex: `$` → `%24`).
- **Timeout**: adicione `?connect_timeout=30` à URL.
- **Rede/WSL2**: teste `ping aws-1-us-east-2.pooler.supabase.com` ou tente em outra rede.
