# Preparação para lojas (iOS / Android) — Expo + EAS

> **Estado e passos vivos:** [`MOBILE-PUBLISH-STATUS.yaml`](./MOBILE-PUBLISH-STATUS.yaml) · [`MOBILE-PUBLISH-ROADMAP.md`](./MOBILE-PUBLISH-ROADMAP.md) · skill `mobile-publish`

## Precisa instalar Xcode / Android Studio?

**Nomes certos**

| O que as pessoas dizem | Nome real | Para quê |
|------------------------|-----------|----------|
| “iPhone Studio / Mac Studio / iOS Studio” | **Xcode** (só no Mac) | Compilar apps iOS localmente, simulador iPhone |
| “Android Studio” | **Android Studio** | Emulador Android, builds locais |

### Com Expo + EAS Build (o nosso caminho)

| Ferramenta | Obrigatória no seu PC? | Quando |
|------------|------------------------|--------|
| **Conta Expo** + `eas init` | Sim | Liga o projeto ao EAS |
| **Apple Developer Program** (~US$99/ano) | Sim (para App Store / TestFlight) | Conta de desenvolvedor Apple |
| **Google Play Console** (taxa única) | Sim (para Play Store) | Conta de desenvolvedor Google |
| **Xcode** | **Não** para o primeiro build na nuvem | Só se quiser simulador iOS **no Mac** ou debug nativo local |
| **Android Studio** | **Não** para build na nuvem | Só se quiser emulador Android no PC |
| **Mac físico** | **Não** para gerar o `.ipa` via EAS | EAS Build corre em servidores Mac da Expo |

Neste PC (WSL/Linux) **não dá** para instalar Xcode. Isso é normal: usamos **EAS Build** na nuvem.

### O que fazer na prática (ordem)

1. Conta em [expo.dev](https://expo.dev)  
2. No projeto: `cd apps/mobile && npx eas-cli login && npx eas init`  
3. Preencher `extra.eas.projectId` no `app.json` (o `eas init` faz isto)  
4. Apple Developer + app no App Store Connect  
5. Google Play Console + app + service account JSON (para `eas submit`)  
6. `eas build --profile preview` (teste interno) → depois `production`  
7. `eas submit` ou upload manual no TestFlight / Play Internal  

Compliance: **sem IAP**; checkout Stripe abre o **browser** (já documentado na matriz).

## O que **não** precisa agora

- Baixar Xcode / Android Studio só “para preparar a loja”  
- Mac Studio (isso é um computador Apple, não uma IDE)  

Quando quiser testar no emulador local, aí sim: Mac + Xcode (iOS) e/ou Android Studio (Android).
