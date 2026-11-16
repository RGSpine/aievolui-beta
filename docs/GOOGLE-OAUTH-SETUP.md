# Google OAuth — login, cadastro parcial e Agenda

Guia passo a passo para configurar **login/cadastro com Google** (Supabase Auth) e manter a **conexão da Agenda** (NextAuth + Calendar API).

---

## Visão geral (dois fluxos OAuth)

| Fluxo | Tecnologia | Redirect URI |
|-------|------------|----------------|
| **Login / Cadastro** | Supabase Auth → Google | `https://<PROJECT_REF>.supabase.co/auth/v1/callback` |
| **Agenda Google Calendar** | NextAuth (já existente) | `https://www.aievolui.com.br/api/auth/callback/google` |

Pode usar **o mesmo Client ID OAuth** no Google Cloud com **as duas URIs** autorizadas.

---

## Parte 1 — Google Cloud Console

### 1.1 Criar ou abrir o projeto

1. Acesse [Google Cloud Console](https://console.cloud.google.com/)
2. Selecione o projeto da AI.Evolui (ou crie um novo)

### 1.2 Ativar APIs

Menu **APIs e serviços** → **Biblioteca** → ative:

- **Google Calendar API** (agenda)

OAuth de login (nome/e-mail) não exige API extra — usa OpenID. **Não** ative Google Drive API.

### 1.3 Tela de consentimento OAuth

**APIs e serviços** → **Tela de consentimento OAuth** (Google Auth Platform → Branding):

| Campo | Valor sugerido |
|-------|----------------|
| Tipo de usuário | Externo |
| Nome do app | AI Evolui |
| E-mail de suporte | contato.ai.evolui@gmail.com |
| Domínios autorizados | `aievolui.com.br` |
| Página inicial | `https://www.aievolui.com.br` |
| Política de privacidade | `https://www.aievolui.com.br/privacidade` |
| Termos de uso | `https://www.aievolui.com.br/terms` |

Enquanto em **Teste**, adicione e-mails de testadores em **Público-alvo** → **Usuários de teste**.

### 1.4 Credenciais OAuth 2.0

**APIs e serviços** → **Credenciais** → **Criar credenciais** → **ID do cliente OAuth**:

- Tipo: **Aplicativo da Web**
- Nome: `AI Evolui Web`

**Origens JavaScript autorizadas** (opcional para server-side, mas recomendado):

```
http://localhost:3000
https://www.aievolui.com.br
https://aievolui.com.br
```

**URIs de redirecionamento autorizados** — adicione **todas**:

```
https://<SEU_PROJECT_REF>.supabase.co/auth/v1/callback
http://localhost:3000/auth/callback
https://www.aievolui.com.br/auth/callback
https://www.aievolui.com.br/api/auth/callback/google
```

> `<SEU_PROJECT_REF>`: Supabase Dashboard → **Settings** → **General** → **Reference ID**  
> Ex.: `https://abcdefghijklmnop.supabase.co/auth/v1/callback`

Copie **Client ID** e **Client Secret**.

---

## Parte 2 — Supabase (login/cadastro Google)

### 2.1 Ativar provedor Google

1. [Supabase Dashboard](https://supabase.com/dashboard) → seu projeto
2. **Authentication** → **Providers** → **Google**
3. Ative o toggle
4. Cole **Client ID** e **Client Secret** do Google Cloud
5. Salve

### 2.2 URLs de redirect

**Authentication** → **URL Configuration**:

| Campo | Valor |
|-------|--------|
| Site URL | `https://www.aievolui.com.br` (prod) ou `http://localhost:3000` (dev) |

**Redirect URLs** — adicione:

```
http://localhost:3000/auth/callback
https://www.aievolui.com.br/auth/callback
http://localhost:3000/auth/confirm
https://www.aievolui.com.br/auth/confirm
aievolui://auth/callback
```

### 2.3 Variáveis no `.env` (já existentes)

```env
SUPABASE_URL=https://<PROJECT_REF>.supabase.co
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_APP_URL=https://www.aievolui.com.br
```

---

## Parte 3 — Vercel / produção (Agenda + NextAuth)

No `.env` da Vercel (já usado pela conexão da Agenda):

```env
AUTH_GOOGLE_ID=<mesmo Client ID ou outro>
AUTH_GOOGLE_SECRET=<mesmo Client Secret ou outro>
AUTH_SECRET=<string aleatória longa>
AUTH_URL=https://www.aievolui.com.br
```

A rota da Agenda continua: **Dashboard → Agenda → Conectar Google** → `/api/integrations/google/connect`.

---

## Parte 4 — Como funciona no app

### Cadastro parcial com Google

1. `/register` → **Cadastrar com Google**
2. Google devolve nome + e-mail
3. Redireciona para `/register/complete`
4. Usuário preenche manualmente: **profissão, conselho, endereço, logo**
5. Vai para `/dashboard/planos` (checkout Básico)

### Login com Google

1. `/login` → **Continuar com Google**
2. Se perfil já completo → dashboard
3. Se incompleto → `/register/complete`

### Agenda Google

1. Usuário **já logado** (e-mail/senha ou Google)
2. Agenda → **Conectar Google** (escopos Calendar + identidade)
3. Tokens salvos no Prisma (`Account`) — separado da sessão Supabase

Dados profissionais (conselho, endereço, logo) ficam em **Meu Perfil** e são usados nas evoluções.

---

## Parte 5 — Testar localmente

```bash
npm run dev
```

1. Abra `http://localhost:3000/login`
2. Clique **Continuar com Google**
3. Use conta de **usuário de teste** (se app OAuth ainda em modo Teste)
4. Complete profissão/conselho em `/register/complete`
5. Na Agenda, teste **Conectar Google**

---

## Troubleshooting

| Erro | Causa provável | Solução |
|------|----------------|---------|
| `redirect_uri_mismatch` | URI não cadastrada no Google | Conferir lista da seção 1.4 |
| Volta ao login com `?error=oauth` | Provider Google off no Supabase ou secret errado | Revisar Parte 2 |
| Google login OK mas sem sessão | `NEXT_PUBLIC_APP_URL` errado | Deve bater com a URL do browser |
| Agenda não conecta | `AUTH_GOOGLE_*` ausente na Vercel | Parte 3 |
| `access_denied` em Teste | E-mail não é testador | Adicionar em Usuários de teste |

---

## Publicação em produção (Google)

Quando for liberar para qualquer usuário Google:

1. Grave vídeo demo (roteiro em `docs/google-oauth-verification.md`)
2. **Central de verificação** → **Enviar para verificação**
3. Após aprovação: status **Em produção**

Escopo sensível `calendar.events` exige verificação Google; login básico (email/profile) costuma ser mais simples.
