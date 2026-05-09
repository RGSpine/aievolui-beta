# ✅ Ativação da Fase Beta - EvoluAI

> ⚠️ **Documento histórico — não usar como referência atual.**
>
> Este arquivo descreve a ativação da beta com **NextAuth v5** (envs `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`) como fonte da identidade de sessão. Hoje a stack é **híbrida**:
>
> - **Sessão da aplicação** (proteção de rotas via `proxy.ts` / `middleware.ts`) — **Supabase Auth** (`supabase.auth.getUser()`).
> - **NextAuth v5** em `src/auth.ts` — **continua existindo**, mas hoje serve apenas para guardar tokens OAuth do Google (`session.accessToken`, escopo `drive.file`, consumido por `src/lib/google-drive.ts`); **não é mais a fonte da identidade da sessão**.
>
> **Para o setup atual, consulte:**
> - `README.md` (Node 20, Prisma, Supabase Storage, RLS de `storage.objects`)
> - `docs/PRISMA-MIGRATE-DRIFT.md` (drift sem perda de dados)
> - `docs/SUPABASE-DB-TROUBLESHOOTING.md` (erros de conexão Supabase)
> - `docs/RLS-TENANT-POLICIES.md` (RLS por tenant)
>
> O conteúdo abaixo é mantido apenas como contexto histórico.

## 📦 Pacotes Necessários

Os seguintes pacotes já estão instalados no projeto:
- ✅ `next-auth@^5.0.0-beta.30`
- ✅ `@auth/prisma-adapter@^2.11.1`
- ✅ `pg@^8.16.3` (driver PostgreSQL)
- ✅ `@types/pg@^8.16.0` (tipos TypeScript)

**Se precisar reinstalar:**
```bash
npm install next-auth@beta @auth/prisma-adapter pg @types/pg
```

## 🔧 Configuração do Schema Prisma

O schema já está configurado corretamente com:
- ✅ Provider: `postgresql`
- ✅ Models do NextAuth: `User`, `Account`, `Session`, `VerificationToken`
- ✅ Model `User` com campos: `profession`, `councilType`, `councilNumber`
- ✅ Models `Patient` e `Evolution` relacionados ao `User`

## 🔑 Variáveis de Ambiente

Certifique-se de que seu `.env.local` contém:

```env
# Database PostgreSQL (Supabase)
DATABASE_URL="postgresql://user:password@host:5432/database?schema=public"

# NextAuth
AUTH_SECRET="sua-chave-secreta-aqui"  # ou NEXTAUTH_SECRET
AUTH_GOOGLE_ID="seu-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="seu-client-secret"

# Gemini AI
GEMINI_API_KEY="sua-chave-gemini"
```

**Gerar AUTH_SECRET:**
```bash
openssl rand -base64 32
```

## 🚀 Comandos para Ativar

### 1. Gerar Prisma Client
```bash
npx prisma generate
```

### 2. Criar e Aplicar Migração no Supabase
```bash
# Criar a migração
npx prisma migrate dev --name init

# OU, se preferir usar db push (mais rápido para desenvolvimento)
npx prisma db push
```

### 3. Verificar Conexão com o Banco
```bash
npx prisma studio
```
Isso abrirá o Prisma Studio para visualizar os dados.

## 📋 Para Supabase Especificamente

### Opção 1: Usar Prisma Migrate (Recomendado)
```bash
# 1. Certifique-se de que DATABASE_URL está configurada
# 2. Execute a migração
npx prisma migrate dev --name init

# 3. Isso criará uma pasta prisma/migrations/ com os arquivos SQL
# 4. Os arquivos SQL serão aplicados automaticamente ao banco
```

### Opção 2: Usar Prisma DB Push (Desenvolvimento)
```bash
# Mais rápido, mas não cria histórico de migrações
npx prisma db push
```

### Opção 3: Aplicar SQL Manualmente no Supabase
```bash
# 1. Gerar o SQL da migração
npx prisma migrate dev --create-only --name init

# 2. Copiar o conteúdo do arquivo SQL gerado em prisma/migrations/XXXX_init/migration.sql
# 3. Colar no SQL Editor do Supabase Dashboard
# 4. Executar o SQL
```

## ✅ Verificação Pós-Ativação

1. **Testar Conexão:**
   ```bash
   npx prisma db pull
   ```
   Se funcionar, a conexão está OK.

2. **Verificar Schema:**
   ```bash
   npx prisma validate
   ```

3. **Iniciar Servidor:**
   ```bash
   npm run dev
   ```

4. **Testar Fluxo:**
   - Acesse `http://localhost:3000`
   - Clique em "Entrar com Google"
   - Complete o onboarding
   - Verifique se redireciona para `/dashboard`

## 🐛 Troubleshooting

### Erro: "P1001: Can't reach database server"
- Verifique se a `DATABASE_URL` está correta
- Verifique se o Supabase permite conexões do seu IP
- No Supabase Dashboard, vá em Settings > Database > Connection Pooling e use a connection string correta

### Erro: "P2002: Unique constraint failed"
- O banco pode já ter dados que conflitam com um `@unique`. **Não usar `--force-reset`** (apaga todos os dados clínicos).
- Procedimento seguro: identificar a constraint violada, limpar/ajustar os registros conflitantes manualmente e reaplicar a migration. Para drift do schema sem perder dados, ver `docs/PRISMA-MIGRATE-DRIFT.md` (uso correto de `prisma db push`).

### Erro: "Invalid AUTH_GOOGLE_ID"
- Verifique se as variáveis estão no `.env.local` (não `.env`)
- Reinicie o servidor após alterar `.env.local`

### Erro: "PrismaClient is not configured"
```bash
npx prisma generate
```

## 📝 Estrutura de Arquivos Criada

```
src/
├── auth.ts                          # Configuração centralizada do NextAuth
├── app/
│   ├── api/
│   │   └── auth/
│   │       └── [...nextauth]/
│   │           └── route.ts         # Rota de API do NextAuth
│   ├── onboarding/
│   │   └── page.tsx                 # Página de onboarding
│   └── actions/
│       ├── user.ts                  # Server Action para atualizar perfil
│       └── ai.ts                     # Server Action atualizada com userId
├── proxy.ts                    # Proxy de proteção de rotas
└── types/
    └── next-auth.d.ts               # Tipos TypeScript para NextAuth
```

## 🎯 Próximos Passos Após Ativação

1. ✅ Testar login com Google
2. ✅ Completar onboarding
3. ✅ Criar uma evolução de teste
4. ✅ Verificar se os dados estão sendo salvos no Supabase
5. ✅ Testar logout e login novamente

