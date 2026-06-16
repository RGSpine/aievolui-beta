# Fase 2 — App mobile nativo (Expo)

Objetivo: apps **iOS** e **Android** na loja, consumindo **`/api/v1`** com Bearer Supabase — sem duplicar lógica clínica no cliente.

## Pré-requisitos (já prontos)

| Item | Status |
|------|--------|
| API v1 (pacientes, evolução, agenda, documentos) | ✅ |
| Auth dual cookie + Bearer (`src/lib/auth/request-auth.ts`) | ✅ |
| Perfil + plano + `billing.subscriptionUrl` (`GET /api/v1/me`) | ✅ |
| PWA validado em produção | ☐ smoke test assinado |

## Stack

- **Expo SDK 52+** + **Expo Router** (file-based)
- **@supabase/supabase-js** + **expo-secure-store** (sessão)
- **fetch** nativo → `https://www.aievolui.com.br/api/v1/*`
- **expo-av** — gravação de áudio (Nova Evolução)
- **EAS Build** — TestFlight + Play Internal Testing

## Estrutura do monorepo

```
apps/mobile/          ← app Expo (este repositório)
  app/                ← rotas (Expo Router)
  lib/                ← api-client, auth, config
  eas.json
  app.json
src/                  ← backend Next.js (inalterado na web)
```

## Milestones

### 2.0 — Bootstrap (1–2 dias)

- [x] Scaffold `apps/mobile` com login + lista de pacientes
- [ ] Conta Expo + EAS project (`eas init`)
- [ ] Variáveis: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_BASE_URL`

### 2.1 — Auth (2–3 dias)

- [ ] Login email/senha via Supabase (mesmo projeto da web)
- [ ] Persistência SecureStore + refresh automático
- [ ] Tela pós-login: `GET /api/v1/me` (nome, plano, link assinatura web)
- [ ] Logout + revogação local
- [ ] (Opcional v1.1) OAuth Google com deep link `aievolui://auth/callback`

### 2.2 — Pacientes + evolução MVP (1–2 semanas)

- [ ] Lista pacientes (`GET /api/v1/patients`)
- [ ] Nova evolução: gravar áudio → `POST /api/v1/evolution` (FormData)
- [ ] Polling job (`GET /api/v1/evolution/jobs/:jobId`)
- [ ] Tela de revisão (texto gerado, action items)
- [ ] Respeitar limites de plano (mensagens da API)

### 2.3 — Agenda PRO (1 semana)

- [ ] Calendário semanal (`GET /api/v1/agenda/appointments`)
- [ ] Criar/editar/cancelar marcação
- [ ] Gate PRO igual à web (`plan.limits`)

### 2.4 — Documentos clínicos (opcional beta)

- [ ] Quota + templates + generate PDF
- [ ] Share sheet nativo para PDF

### 2.5 — Lojas (2–3 semanas)

- [ ] Ícones/splash nativos (reutilizar `public/icons/`)
- [ ] Política de privacidade linkada (já na web)
- [ ] App Store: categoria Medical, data safety, **sem IAP de assinatura**
- [ ] Play Console: data safety (saúde), Internal Testing → closed beta
- [ ] TestFlight + Play Internal → feedback → Product Hunt

## Auth mobile (fluxo)

```mermaid
sequenceDiagram
  participant App as Expo App
  participant SB as Supabase Auth
  participant API as /api/v1

  App->>SB: signInWithPassword
  SB-->>App: access_token + refresh_token
  App->>App: SecureStore
  App->>API: GET /me (Authorization Bearer)
  API-->>App: perfil + plano + billing.subscriptionUrl
```

## Billing (regra de produto)

- App **não vende** plano in-app.
- Se plano Free/Starter limitado → CTA **“Gerenciar assinatura na web”** abre `billing.subscriptionUrl` no browser (`Linking.openURL`).
- Apple/Google: descrever que assinatura é feita no site.

## Comandos (após bootstrap)

```bash
cd apps/mobile
npm install
npx expo start

# build preview
eas build --profile preview --platform all

# produção lojas
eas build --profile production --platform all
eas submit --platform ios
eas submit --platform android
```

## Segurança LGPD

- Tokens só em SecureStore (nunca AsyncStorage plain)
- Sem cache offline de dados clínicos na v1
- Sentry com tag `client=ios|android`
- Logs sem PII no app

## Backlog pós-Fase 0 (backend, paralelo)

- [ ] Signed URL upload áudio/exames (reduz payload FormData no mobile)
- [ ] Testes integração automatizados `/api/v1`
- [ ] Revisão RLS (`docs/SECURITY-ASSESSMENT-RLS.md`)

## Critério “Fase 2 beta fechada”

- [ ] Login + lista pacientes + nova evolução por áudio em dispositivo real
- [ ] TestFlight + Play Internal com ≥5 beta testers
- [ ] Zero regressão na web/PWA
