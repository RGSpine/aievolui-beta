# Setup Fase Beta - EvoluAI

> ⚠️ **Documento histórico — não usar como referência atual.**
>
> Este arquivo descreve o setup original da fase beta, quando o **NextAuth v5 + Google Provider** era a fonte da identidade de sessão. Hoje a stack é **híbrida**:
>
> - **Sessão da aplicação** (proteção de rotas via `proxy.ts` / `middleware.ts`) — **Supabase Auth** (`supabase.auth.getUser()`); envs `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. RLS por tenant usa `auth.uid()` / `auth_user_id`.
> - **NextAuth v5** em `src/auth.ts` — **continua existindo**, mas serve apenas ao fluxo OAuth do Google e à persistência do `accessToken` em `session.accessToken`, consumido por `src/lib/google-drive.ts` (escopo `drive.file`). **Não é mais a fonte da identidade da sessão.**
>
> **Para o setup atual, consulte:**
> - `README.md` (Node 20, Prisma, Supabase Storage)
> - `docs/RLS-TENANT-POLICIES.md` (RLS por tenant)
> - `docs/2FA-SETUP.md` (MFA/TOTP)
> - `docs/SUPABASE-REDIRECT-CONFIG.md` (Redirect URLs do Supabase Auth)
> - `.cursor/rules/security-gold-standard.mdc` (regras de segurança canônicas)
>
> O conteúdo abaixo é mantido apenas como contexto histórico (LGPD/auditoria/arqueologia de PRs).

## ✅ Implementações Realizadas

### 1. **Prisma Schema (PostgreSQL)**
- ✅ Migrado de SQLite para PostgreSQL
- ✅ Model `User` com campos de autenticação e perfil profissional
- ✅ Model `Patient` vinculado ao `User` (isolamento por usuário)
- ✅ Model `Evolution` com campos `content`, `rawData`, `pdfUrl`
- ✅ Models de autenticação: `Account`, `Session`, `VerificationToken`

### 2. **NextAuth.js v5**
- ✅ Configurado com Google Provider
- ✅ Scope do Google Drive incluído (`https://www.googleapis.com/auth/drive.file`)
- ✅ Prisma Adapter configurado
- ✅ Callbacks de sessão para incluir dados profissionais

### 3. **Tela de Onboarding**
- ✅ Rota `/onboarding` criada
- ✅ Formulário com dropdown de profissões
- ✅ Conselho preenchido automaticamente baseado na profissão
- ✅ Validação e salvamento no banco

### 4. **Proteção de Rotas**
- ✅ Middleware configurado
- ✅ Redirecionamento automático para onboarding se faltar dados
- ✅ Proteção de rotas `/dashboard/*`

### 5. **Server Actions Atualizadas**
- ✅ `generateEvolution` agora usa `userId` para isolar dados
- ✅ `updateUserProfile` para onboarding
- ✅ Busca de pacientes por usuário

## 🔑 Variáveis de Ambiente Necessárias

Adicione as seguintes variáveis no arquivo `.env.local` na raiz do projeto:

```env
# Database PostgreSQL
DATABASE_URL="postgresql://user:password@localhost:5432/evoluai?schema=public"

# NextAuth
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="sua-chave-secreta-aqui"

# Google OAuth
GOOGLE_CLIENT_ID="seu-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="seu-client-secret"

# Gemini AI
GEMINI_API_KEY="sua-chave-gemini"
```

## 📋 Próximos Passos

### 1. **Configurar Google OAuth**
1. Acesse [Google Cloud Console](https://console.cloud.google.com/)
2. Crie um novo projeto ou selecione um existente
3. Ative a API "Google+ API" e "Google Drive API"
4. Vá em "Credenciais" > "Criar credenciais" > "ID do cliente OAuth"
5. Configure:
   - Tipo: Aplicativo da Web
   - URIs de redirecionamento autorizados: `http://localhost:3000/api/auth/callback/google`
   - Para produção: adicione sua URL de produção
6. Copie o `Client ID` e `Client Secret` para o `.env.local`

### 2. **Gerar NEXTAUTH_SECRET**
Execute no terminal:
```bash
openssl rand -base64 32
```
Cole o resultado no `.env.local` como `NEXTAUTH_SECRET`

### 3. **Configurar PostgreSQL**
Opções:
- **Local:** Instale PostgreSQL localmente
- **Cloud:** Use serviços como:
  - [Supabase](https://supabase.com/) (gratuito)
  - [Neon](https://neon.tech/) (gratuito)
  - [Railway](https://railway.app/) (gratuito)
  - [Vercel Postgres](https://vercel.com/storage/postgres)

Copie a connection string e adicione como `DATABASE_URL`

### 4. **Rodar Migrações**
```bash
npx prisma migrate dev --name init
npx prisma generate
```

### 5. **Testar o Fluxo**
1. Inicie o servidor: `npm run dev`
2. Acesse `http://localhost:3000`
3. Clique em "Entrar com Google"
4. Complete o onboarding
5. Teste criar uma evolução

## 🎯 Funcionalidades Implementadas

- ✅ Login com Google
- ✅ Onboarding de perfil profissional
- ✅ Isolamento de dados por usuário
- ✅ Proteção de rotas
- ✅ Middleware de autenticação
- ✅ Logout funcional

## ⚠️ Observações Importantes

1. **Google Drive Scope:** O scope `drive.file` foi adicionado, mas a integração com Drive ainda não foi implementada. Isso será necessário para salvar PDFs na nuvem.

2. **Schema do Evolution:** Os campos antigos (`queixa`, `diagnostico`, `conduta`, `transcricaoCompleta`, `transcricaoCorrigida`) foram substituídos por:
   - `content`: Texto final formatado
   - `rawData`: Transcrição bruta
   - `pdfUrl`: URL do PDF (quando implementar upload)

3. **Migração de Dados:** Se você tinha dados no SQLite, será necessário criar um script de migração ou recriar os dados após migrar para PostgreSQL.

## 🐛 Troubleshooting

### Erro: "PrismaClient is not configured"
Execute: `npx prisma generate`

### Erro: "Invalid DATABASE_URL"
Verifique se a connection string do PostgreSQL está correta.

### Erro: "Google OAuth redirect_uri_mismatch"
Certifique-se de que a URI de redirecionamento no Google Console corresponde exatamente à URL do seu app.

### Middleware não funciona
Verifique se o arquivo `proxy.ts` está na raiz de `src/` e não dentro de `app/`.

