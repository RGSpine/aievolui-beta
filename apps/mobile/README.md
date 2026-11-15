# AI.Evolui — App mobile (Fase 2)

App **Expo (React Native)** consumindo `/api/v1` com Bearer Supabase. Publicação nas lojas via **EAS Build**.

## Setup dev

```bash
cd apps/mobile
cp .env.example .env
# EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, EXPO_PUBLIC_API_BASE_URL
npm install
npm run start:tunnel   # ou start:lan
```

## Telas (Milestone 2.2–2.4)

| Aba | Rota | API |
|-----|------|-----|
| Pacientes | `/patients`, `/patients/[id]` | `GET /patients`, `GET /patients/:id` |
| Agenda | `/agenda` | `GET/POST /agenda/appointments`, cancel |
| Evolução | `/evolution` | upload sign + `POST /evolution` + `POST /evolution/save` |
| Documentos | `/documents` | types, quota, `POST /documents/generate` + share PDF |
| Ester | `/chat`, `/chat/[patientId]` | `GET/POST /clinical-chat`, sessão, cota |
| Conta | `/profile` | `GET /me` |

## EAS — primeiro build (Milestone 2.5)

```bash
npm install -g eas-cli
eas login

cd apps/mobile
# Preencher .env (mesmas vars EXPO_PUBLIC_*)
eas init                    # grava projectId em app.json → extra.eas.projectId

# Preview (APK Android + IPA interno iOS)
eas build --profile preview --platform android
eas build --profile preview --platform ios

# Produção lojas (após TestFlight / Play Internal OK)
eas build --profile production --platform all
eas submit --platform ios
eas submit --platform android
```

### Variáveis no EAS

No [Expo dashboard](https://expo.dev) → projeto → **Environment variables** (ou `eas env:create`):

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_API_BASE_URL` = `https://www.aievolui.com.br/api/v1`

> **Nunca** coloque `SUPABASE_SERVICE_ROLE_KEY` no app mobile.

### Lojas — regras de produto

- **Sem IAP** de assinatura; plano é gerido em [aievolui.com.br/dashboard/planos](https://www.aievolui.com.br/dashboard/planos).
- Política de privacidade: link em `app.json` → `privacy`.
- Categoria sugerida: **Medical** (App Store) / **Saúde** (Play).
- Data safety: declarar dados de saúde, áudio (microfone), conta (e-mail).

## WSL2 + Expo Go

Ver scripts `npm run start:lan` e `start:tunnel` — [`docs/FASE-2-MOBILE-EXPO.md`](../../docs/FASE-2-MOBILE-EXPO.md).
