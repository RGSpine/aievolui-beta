# Habilitar 2FA (MFA) no Supabase — AI.Evolui

Passos para ativar segundo fator de autenticação (TOTP) para contas profissionais, conforme o roadmap de segurança.

## Onde configurar

- **Supabase Dashboard** — seu projeto — **Authentication** — **Providers** ou **Settings**.

## Habilitar MFA no projeto

1. Acesse o Supabase Dashboard e selecione o projeto.
2. Menu lateral: **Authentication** — **Providers**.
3. Confira se **Email** (e **Google**, se usar) estão habilitados.
4. Em **Authentication** — **Settings** (ou **MFA**), procure por **Multi-Factor Authentication** / **Enable MFA**.
5. Ative **TOTP** (ex.: Google Authenticator, Authy).

Se a opção não aparecer, consulte a documentação atual do Supabase: Supabase Auth MFA.

## No aplicativo

- O Supabase Client suporta fluxos com MFA; após login com senha, o usuário pode ser desafiado a informar o código TOTP.
- Se o projeto ainda não tiver telas de verificação em duas etapas, será necessário detectar quando o login exige MFA, mostrar um passo para o usuário digitar o código do app e chamar o método correspondente do Supabase para completar o login.

## Checklist

- [ ] MFA/TOTP habilitado no projeto no Supabase Dashboard.
- [ ] Fluxo de login no app atualizado para solicitar e validar código TOTP quando MFA estiver ativo (se aplicável).
- [ ] Comunicar aos usuários que podem ativar 2FA no perfil (se o Supabase oferecer essa opção).

## Referência

- Roadmap: `docs/SECURITY-AND-SCALABILITY-ROADMAP.md` (médio prazo, 2FA para contas profissionais).
