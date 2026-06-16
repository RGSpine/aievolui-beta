# AI.Evolui — App mobile (Fase 2)

App **Expo** consumindo `/api/v1` com Bearer Supabase.

## Setup

```bash
cd apps/mobile
cp .env.example .env
# Preencher EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run start:lan    # WSL2 + celular na mesma Wi‑Fi (recomendado)
```

### WSL2 + Expo Go no celular

O comando `npx expo start` sozinho mostra um IP `172.x` **invisível** para o telefone. Por isso o QR code não funciona.

**Opção A — LAN (recomendada, mesma Wi‑Fi)**

```bash
npm run start:lan
```

No Expo Go, use a URL `exp://SEU_IP_WIFI:8081` (o script imprime o IP). Se ainda falhar, rode **uma vez** no **PowerShell como Administrador** no Windows (o script mostra o comando `portproxy` com o IP WSL correto).

**Opção B — Tunnel (funciona sem portproxy)**

```bash
npx expo login          # conta Expo grátis — complete email/senha
npm run start:tunnel    # QR exp.direct
```

> O `--tunnel` pediu login e parou porque o prompt foi cancelado. Faça `npx expo login` **antes** de subir o tunnel.

**Opção C — Android via USB**

Com depuração USB ativa: `adb reverse tcp:8081 tcp:8081` e depois `npx expo start --localhost`.

Escaneie o QR no **Expo Go** (dev) ou use simulador (`a` no terminal do Expo).

## EAS (builds loja)

```bash
npm install -g eas-cli
eas login
eas init   # gera projectId em app.json
eas build --profile preview --platform all
```

## Telas atuais (Milestone 2.0)

| Tela | Rota | API |
|------|------|-----|
| Login | `/login` | Supabase Auth |
| Pacientes | `/(app)` | `GET /patients` |
| Conta | `/(app)/profile` | `GET /me` |

Próximo: Nova evolução por áudio → ver [`docs/FASE-2-MOBILE-EXPO.md`](../../docs/FASE-2-MOBILE-EXPO.md).
