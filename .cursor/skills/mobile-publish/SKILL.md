---
name: mobile-publish
description: >-
  Publicação do app Expo em apps/mobile (SDK 54 → TestFlight/Play → lojas).
  Usar ao falar de Expo Go, EAS Build, TestFlight, Play Internal, Apple Developer,
  Google Play, upgrade SDK 58, Expo Simulators, tunnel WSL, ou "em que passo
  estamos" na publicação mobile. Sempre ler docs/MOBILE-PUBLISH-STATUS.yaml
  primeiro e atualizar status ao avançar.
---

# Publicação mobile AI.Evolui

## Primeira ação (obrigatória)

1. Ler **`docs/MOBILE-PUBLISH-STATUS.yaml`** (estado vivo).
2. Ler **`docs/MOBILE-PUBLISH-ROADMAP.md`** se precisar de contexto/comandos.
3. Anunciar ao humano: `current_step` + próximos 1–2 passos + blockers.
4. Respeitar `decisions.*` do YAML — não reabrir caminhos fechados sem pedido explícito.

## Identificar o passo

| Sinal | Ação |
|-------|------|
| `current_step: P*` | Trabalhar esse passo |
| Algum `status: in_progress` | Continuar esse |
| Nenhum in_progress | Primeiro `pending` na ordem P0→P9 |
| `status: blocked` | Resolver `blockers` antes de avançar |
| `P8` / SDK 58 | Só se humano pedir ou P6+ estável e calendário de loja |

Ordem: **P0 → P1 → P2 → P3∥P4 → P5 → P6 → P7 → P8 (deferred) → P9**.  
`OPT_SIM` = skip por defeito.

## Ao concluir / bloquear

Atualizar o YAML:

- `status` do passo → `done` | `blocked` | `deferred`
- `current_step` → próximo ID
- `updated_at` (ISO) e `updated_by: agent`
- `evidence` / `blockers` / `next_actions_for_human` conforme realidade

Não marcar `done` sem evidência verificável (comando OK, URL de build, confirmação do humano no telemóvel).

## Decisões (não contradizer)

- **SDK 54** agora; **não** SDK 58 antes do 1º TestFlight (P6).
- **Node 22** (`.nvmrc`).
- QA real pré-utilizadores = **P6 TestFlight + Play Internal**, não Expo Go sozinho.
- Expo Simulators = opcional (pago); Free `available: false`.
- Sem IAP; Stripe no browser.
- WSL: `npm run start:tunnel`; Android Go 54 via APK se a Play for SDK 58.

## Comandos frequentes

```bash
cd apps/mobile && nvm use
npx expo whoami
npm run start:tunnel
npx eas-cli@latest whoami
npx eas-cli@latest build --profile preview --platform ios
npx eas-cli@latest build --profile preview --platform android
```

Auth Expo inválida: `unset EXPO_TOKEN` → `npx expo logout` → `npx expo login` (não colar Access Token no login por password).

## Resposta ao humano

Em perguntas “onde estamos / o que falta”:

1. Passo atual (ID + título).
2. Status one-liner.
3. Próximo passo concreto (comando ou ação humana).
4. Não listar toda a roadmap salvo se pedido.

## Referências

- `docs/MOBILE-PUBLISH-STATUS.yaml`
- `docs/MOBILE-PUBLISH-ROADMAP.md`
- `docs/MOBILE-STORE-PREP.md`
- `apps/mobile/eas.json` / `apps/mobile/app.json`
