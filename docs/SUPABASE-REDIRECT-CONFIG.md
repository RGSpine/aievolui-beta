# Configuração de Redirect URLs — Supabase

Para o fluxo de confirmação de e-mail funcionar corretamente, é necessário configurar as URLs de redirect no Supabase.

## Passos no Supabase Dashboard

1. Acesse **Supabase Dashboard** → seu projeto
2. Menu lateral: **Authentication** → **URL Configuration**
3. Em **Redirect URLs**, adicione:
   - `http://localhost:3000/auth/confirm` (desenvolvimento)
   - `https://www.aievolui.com.br/auth/confirm` (produção)
   - `http://localhost:3000/auth/callback` (OAuth Google — web/dev)
   - `https://www.aievolui.com.br/auth/callback` (OAuth Google — web/prod)
   - `aievolui://auth/callback` (OAuth Google — app Expo nativo)
4. Confira se o **Site URL** está correto (ex.: `https://www.aievolui.com.br`)

### Via Management API (agente / script)

Com um **Access Token** válido (Account → Access Tokens) e o project ref:

```bash
# GET atual → PATCH uri_allow_list incluindo aievolui://auth/callback
curl -s "https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
```

O `SUPABASE_ACCESS_TOKEN` no `.env` precisa ser um token de conta (não a service role). Se a API responder `Invalid access token`, regenere o token no dashboard e atualize o `.env`.

Guia completo (Google Cloud + Supabase + Agenda): `docs/GOOGLE-OAUTH-SETUP.md`

## Link expirado (otp_expired)

O link de confirmação do Supabase expira em **24 horas** por padrão. Se o usuário clicar após esse período, receberá o erro "Email link is invalid or has expired". Para alterar:

- **Authentication** → **Email Templates** → ajustar o tempo de expiração (se disponível)
- Ou solicitar um novo link via "Reenviar e-mail de confirmação" na tela de login
