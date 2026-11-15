# Fase 2 — App mobile nativo (Expo)

## Objetivo (redefinido jun/2026)

Apps **iOS** e **Android** nas lojas com **paridade funcional total** ao dashboard web/PWA: **mesmas features, mesmos dados, mesmo backend** (`/api/v1` + serviços compartilhados), **layout adaptado ao mobile** (referência UX: PWA em produção).

> Matriz detalhada web ↔ mobile: [`docs/MOBILE-WEB-PARITY-MATRIX.md`](./MOBILE-WEB-PARITY-MATRIX.md)  
> Lojas / Xcode / Android Studio: [`docs/MOBILE-STORE-PREP.md`](./MOBILE-STORE-PREP.md)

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

### 2.1 — Auth ✅

- [x] Login email/senha via Supabase
- [x] SecureStore + logout
- [x] `GET /api/v1/me` (perfil + plano)
- [x] Refresh token estável (skew + retry 401)
- [x] OAuth Google (`signInWithGoogle` + `aievolui://auth/callback` / Expo URL)
  - Supabase → Authentication → URL Configuration: adicionar `aievolui://auth/callback` e a URL do Expo Go em dev

### 2.2 — Pacientes + evolução (MVP atual) 🟡

- [x] Lista, ficha resumida, áudio, revisão, save, picker paciente
- [x] **M2.6 (parcial):** exames via signed URL, modo só exames, banner limites, PDF share (`POST /api/v1/evolution/pdf`)
- [x] **M2.6b:** merge pós-gravação, copiar última evolução, `appointmentId` no save, evoluir do slot agenda
- [x] **M2.7 (parcial):** busca pacientes, ficha com todas evoluções, pasta exames PRO
- [x] Action items editáveis na ficha (`POST /api/v1/patients/:id/action-items/toggle`)
- [x] Handout + métricas clínicas (texto) na ficha
- [x] Evolução visual: `GET/POST/DELETE /api/v1/patients/:id/metrics` + UI séries/barras/CRUD
- [x] Documento gerado → `examId` + atalho para pasta do paciente
- [x] Dados fiscais do paciente (CPF mascarado + consentimento)
- [x] Revisão por texto (`revisionMode`) + alerta de homônimos (`GET /patients/similar`)
- [x] Enrichment pós-IA (acrescentar áudio/exames com merge)
- [ ] Geração IA / radar / partilha de gráficos (permanece na web)

### 2.3 — Agenda ✅

- [x] Listar semana, criar/cancelar, evoluir do slot
- [x] **M2.8:** vista semanal + feriados, criar/editar modal, picker paciente, conflito 409, intake voz/foto
- [x] Cores de confirmação + fluxo rápido Confirmar; meta preço/notas no formulário
- [x] Projeção financeira da semana + lote tratamento/plano (`/agenda/treatment-batch`)
- [x] Relatórios voz/texto Premium (`POST /api/v1/agenda/report`)
- [x] Google Agenda: status/import/sync/disconnect API v1; ligar OAuth 🌐 na web

### 2.4 — Documentos 🟡

- [x] Tipos, quota, gerar + share PDF
- [x] **M2.9:** templates listagem, revisão IA, extrair evoluções, enrichment áudio/anexo, e-mail
- [x] Upload/gestão de templates (`POST/DELETE /documents/templates`)

### 2.4b — Paciente (Mapa de Saúde) 🟡

- [x] `GET /api/v1/whoami` separa paciente e profissional
- [x] Bearer + `x-health-profile-id` no contexto B2C
- [x] App: capa, consulta (áudio/laudo), estado, check-in, relato, agenda, consultas, linha e assistente
- [x] Marcar horário na vitrine dentro do app (agenda liberada + ofertas publicadas)

### 2.5 — Lojas (só após paridade ≥95%)

- [x] `eas.json` profiles
- [x] Guia lojas vs Xcode/Android Studio: `docs/MOBILE-STORE-PREP.md`
- [ ] `eas init` + TestFlight + Play Internal (conta Expo + Apple/Google Developer)
- [ ] Compliance lojas (sem IAP; checkout via web)

### 2.6 — Chat clínico PRO 🟡

- [x] API v1: lista, thread, cota, limpar sessão, pergunta texto/áudio (`/api/v1/clinical-chat`)
- [x] UI mobile: aba Ester, thread, citações, áudio, gate Premium
- [x] Indicações proativas (Descobrir) no app

### 2.7 — Consultório financeiro ✅

- [x] API v1: relatório do período, extrato e lançamento manual (`/api/v1/finances`)
- [x] Aba Caixa no app (gate Premium, entrada com paciente, despesa só admin)
- [x] Agente por texto, áudio ou foto, com confirmação antes de gravar
- [x] Catálogo de serviços no app (listar; ADMIN cria/edita/ativa/exclui)
- [x] Pacotes/sessões (`GET/POST /finances/purchases` + UI)
- [x] Despesas fixas ADMIN (`GET/POST/PATCH /finances/recurring` + UI)
- [x] Export fiscal CSV Receita Saúde (`/finances/fiscal-export`)
- [x] Dados fiscais do paciente (`/patients/:id/fiscal`)
- [ ] NFS-e emissão / certificado A1 (web-only)

### 2.8 — Dashboard, stats, suporte, perfil completo ✅

- [x] Home dashboard (atalhos + uso plano)
- [x] Estatísticas (totais, gráfico, metas Profissional+, perfil clínico, conquistas)
- [x] Suporte/feedback (e-mail SAC + WhatsApp Premium)
- [x] Dicas gravação
- [x] Editar perfil profissional (nome, telefone, profissão, conselho, endereço)
- [x] Logo e fiscal no app (certificado A1 / BYOK Notaas permanece na web)
- [x] Planos in-app (info) + checkout 🌐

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
- [x] **API v1 chat clínico** + Indicações
- [ ] **API v1 financeiro** (paridade mobile)
- [x] **API v1 perfil PATCH** + stats
- [ ] Suporte, pasta exames paciente
