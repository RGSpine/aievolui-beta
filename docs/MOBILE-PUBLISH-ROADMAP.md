# Roadmap de publicação — AI.Evolui Mobile

**Fonte de verdade do progresso:** [`MOBILE-PUBLISH-STATUS.yaml`](./MOBILE-PUBLISH-STATUS.yaml)  
**Skill do agente:** `.cursor/skills/mobile-publish/SKILL.md`

Este documento explica *o quê* e *porquê*. O YAML guarda *em que passo estamos*.

---

## Como o agente identifica o passo atual

1. Abrir `docs/MOBILE-PUBLISH-STATUS.yaml`.
2. Ler `current_step` e `steps.*.status`.
3. O passo ativo é o de `status: in_progress`, ou o primeiro `pending` na ordem P0→P9 se nenhum estiver `in_progress`.
4. Respeitar `decisions.*` (não reabrir SDK 58 / Simulators como caminho principal sem pedido explícito).
5. Ao concluir um passo: atualizar o YAML (`status: done`, `current_step` = próximo, `updated_at`).
6. Se bloqueado: `status: blocked` + preencher `blockers`.

Ordem canónica: **P0 → P1 → P2 → P3/P4 (paralelo) → P5 → P6 → P7 → (P8 diferido) → P9**.

---

## Decisões fechadas (2026-11-14/15)

| Tema | Decisão |
|------|----------|
| SDK Expo | **Ficar no 54** para Expo Go iPhone + Android. **Não** subir a 58 antes do 1º TestFlight. |
| Node | **22** (`.nvmrc` na raiz e em `apps/mobile`). |
| Caminho de QA | Expo Go 54 → **EAS preview** → **TestFlight Internal + Play Internal** → beta clínicos → lojas. |
| Expo Simulators (pago) | Opcional; **não** substitui telemóvel nem TestFlight. Free = sem acesso. |
| Xcode / Android Studio no PC | **Não** obrigatório (WSL + EAS Build na nuvem). |
| Monetização | Sem IAP; Stripe no **browser**. |

---

## Mapa dos passos

| ID | Nome | Critério de saída |
|----|------|-------------------|
| **P0** | Node 22 + deps SDK 54 | `node -v` ≥22; Metro sobe sem erro de `react-native-web` |
| **P1** | Expo + EAS ligados | `projectId` em `app.json`; `eas whoami` / `expo whoami` OK |
| **P2** | Smoke Expo Go 54 | App abre no iPhone e Android; login + fluxo básico |
| **P3** | Apple Developer + ASC | App criado; Team ID / ascAppId; placeholders `eas.json` preenchidos |
| **P4** | Google Play Console | App + internal track; service account (gitignored) |
| **P5** | EAS Build `preview` | Build iOS/Android succeeded |
| **P6** | TestFlight + Play Internal | Instalável; checklist QA do YAML verde |
| **P7** | Beta clínicos fechada | 2–5 testers sem blockers críticos |
| **P8** | Upgrade SDK → 58 | **Diferido** — depois de P6 estável; 54→55→57→58 (saltar 56); migrar `expo-av` |
| **P9** | Lojas públicas | Review aprovado / publicado |
| **OPT_SIM** | Expo Simulators | Skip por defeito |

---

## P2 — Expo Go (detalhe WSL)

```bash
cd apps/mobile
nvm use          # 22
npx expo whoami  # se falhar: unset EXPO_TOKEN && npx expo logout && npx expo login
npm run start:tunnel
```

- **Android:** instalar [Expo Go SDK 54](https://expo.dev/go?sdkVersion=54&platform=android&device=true) (a Play Store pode estar em 58).
- **iPhone:** Expo Go da App Store (SDK 54).
- **Não** usar `exp://172.22.x` (IP WSL inacessível do telemóvel).

Token Expo: nunca no `.env` do app; só `EXPO_PUBLIC_*`. Se token vazou no terminal → revogar em expo.dev.

---

## P5 / P6 — comandos

```bash
cd apps/mobile
npx eas-cli@latest build --profile preview --platform ios
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest submit --platform ios   # após P3
# Android: submit track internal ou upload manual
```

Perfis em `apps/mobile/eas.json`: `development` | `preview` | `production`.  
API: `EXPO_PUBLIC_API_BASE_URL=https://www.aievolui.com.br/api/v1`.

---

## O que cada ferramenta valida

| Ferramenta | Valida | Não valida |
|------------|--------|------------|
| Expo Go 54 | UI, rotas, API, iteração rápida | Binário final, store, performance nativa completa |
| TestFlight / Play Internal | App real pré-loja (áudio, deep links, cold start) | — |
| Expo Simulators | Smoke em nuvem sem Mac | Mic/câmera reais, rede móvel, UX clínica no bolso |

**Erro a evitar:** Expo Go → loja pública sem P6.  
**Erro a evitar:** pagar Simulators à espera que substitua TestFlight.  
**Erro a evitar:** bloquear P5/P6 à espera do SDK 58.

---

## Referências

- [`MOBILE-STORE-PREP.md`](./MOBILE-STORE-PREP.md) — Xcode/Android Studio vs EAS  
- [`MOBILE-DEPLOY-STRATEGY.md`](./MOBILE-DEPLOY-STRATEGY.md) — não misturar push mobile com web/DB  
- [`MOBILE-WEB-PARITY-MATRIX.md`](./MOBILE-WEB-PARITY-MATRIX.md) — paridade features  
- [Upgrade Expo SDK](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/) (só em P8)  
- [Expo Go mismatch](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/)
