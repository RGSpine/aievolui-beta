# Fase 2 — App mobile nativo (Expo)

## Objetivo (redefinido jun/2026)

Apps **iOS** e **Android** nas lojas com **paridade funcional total** ao dashboard web/PWA: **mesmas features, mesmos dados, mesmo backend** (`/api/v1` + serviços compartilhados), **layout adaptado ao mobile** (referência UX: PWA em produção).

> Matriz detalhada web ↔ mobile: [`docs/MOBILE-WEB-PARITY-MATRIX.md`](./MOBILE-WEB-PARITY-MATRIX.md)

**Não** duplicar lógica clínica no cliente — expandir **API v1** onde hoje só existem Server Actions web.

### Exceções documentadas (não reduzem o produto)

- Checkout **Stripe** abre browser (sem IAP nas lojas); comparativo de planos e limites **no app**.
- **OAuth Google Calendar** pode usar browser para consent.
- Painel **`/admin`** opcional no mobile (recomendado web-only).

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

### 2.0 — Bootstrap ✅

- [x] Scaffold `apps/mobile` com login + lista de pacientes
- [x] Variáveis `EXPO_PUBLIC_*`
- [ ] Conta Expo + EAS project (`eas init`)

### 2.1 — Auth 🟡

- [x] Login email/senha via Supabase
- [x] SecureStore + logout
- [x] `GET /api/v1/me` (perfil + plano)
- [ ] Refresh token estável
- [ ] OAuth Google (`aievolui://auth/callback`)

### 2.2 — Pacientes + evolução (MVP atual) 🟡

- [x] Lista, ficha resumida, áudio, revisão, save, picker paciente
- [x] **M2.6 (parcial):** exames via signed URL, modo só exames, banner limites, PDF share (`POST /api/v1/evolution/pdf`)
- [x] **M2.6b:** merge pós-gravação, copiar última evolução, `appointmentId` no save, evoluir do slot agenda
- [x] **M2.7 (parcial):** busca pacientes, ficha com todas evoluções, pasta exames PRO
- [ ] Paridade restante: enrichment, revisionMode, action items editáveis

### 2.3 — Agenda 🟡

- [x] Listar semana, criar/cancelar, evoluir do slot
- [x] **M2.8:** vista semanal + feriados, criar/editar modal, picker paciente, conflito 409, intake voz/foto
- [ ] Paridade restante: cores meta consulta, lote plano, projeção financeira, relatórios voz PRO

### 2.4 — Documentos 🟡

- [x] Tipos, quota, gerar + share PDF
- [x] **M2.9:** templates listagem, revisão IA, extrair evoluções, enrichment áudio/anexo, e-mail
- [ ] Upload/gestão de templates no mobile (web-only por ora)

### 2.5 — Lojas (só após paridade ≥95%)

- [x] `eas.json` profiles
- [ ] `eas init` + TestFlight + Play Internal
- [ ] Compliance lojas (sem IAP; checkout via web)

### 2.6 — Chat clínico PRO ❌

- [ ] API v1 (`/clinical-chat/*` ou equivalente)
- [ ] UI mobile espelhando `/dashboard/clinical-chat`

### 2.7 — Consultório financeiro ❌

- [ ] API v1 finanças + agente
- [ ] UI mobile espelhando `/dashboard/finances`

### 2.8 — Dashboard, stats, suporte, perfil completo ❌

- [ ] Home dashboard (atalhos + uso plano)
- [ ] Estatísticas, suporte/feedback, dicas gravação
- [ ] Editar perfil, logo, fiscal
- [ ] Planos in-app (info) + checkout 🌐

## Critério “pronto para lojas”

- [ ] **≥95%** das linhas da matriz em ✅ ou exceção 🌐 documentada
- [ ] TestFlight + Play Internal com ≥5 beta testers
- [ ] Zero regressão web/PWA
- [ ] Sentry `client=ios|android`

## Critério “beta técnica” (atingido parcialmente)

- [x] Login + pacientes + nova evolução por áudio em dispositivo real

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

- App **não processa pagamento in-app** (IAP).
- **Planos, limites e uso** são exibidos **no app**; checkout Stripe abre `billing.subscriptionUrl` no browser.
- Apple/Google: descrever que assinatura é concluída no site.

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

- [x] Signed URL upload áudio/exames
- [x] Testes automatizados `/api/v1`
- [x] Revisão RLS — [`docs/RLS-REVIEW-2026-06.md`](./RLS-REVIEW-2026-06.md)
- [ ] **API v1 chat clínico** (paridade mobile)
- [ ] **API v1 financeiro** (paridade mobile)
- [ ] **API v1 perfil PATCH**, stats, suporte, pasta exames paciente
