# Configuração de Redirect URLs — Supabase

Para o fluxo de confirmação de e-mail funcionar corretamente, é necessário configurar as URLs de redirect no Supabase.

## Passos no Supabase Dashboard

1. Acesse **Supabase Dashboard** → seu projeto
2. Menu lateral: **Authentication** → **URL Configuration**
3. Em **Redirect URLs**, adicione:
   - `http://localhost:3000/auth/confirm` (desenvolvimento)
   - `https://www.aievolui.com.br/auth/confirm` (produção)
   - `http://localhost:3000/auth/callback` (OAuth Google — dev)
   - `https://www.aievolui.com.br/auth/callback` (OAuth Google — prod)
4. Confira se o **Site URL** está correto (ex.: `https://www.aievolui.com.br`)

Guia completo (Google Cloud + Supabase + Agenda): `docs/GOOGLE-OAUTH-SETUP.md`

## Link expirado (otp_expired)

O link de confirmação do Supabase expira em **24 horas** por padrão. Se o usuário clicar após esse período, receberá o erro "Email link is invalid or has expired". Para alterar:

- **Authentication** → **Email Templates** → ajustar o tempo de expiração (se disponível)
- Ou solicitar um novo link via "Reenviar e-mail de confirmação" na tela de login
