# Arquitetura mobile — AI.Evolui

Este documento define como o produto web (Next.js) e o app nativo (Expo) coexistem, sem duplicar regras de negócio nem comprometer LGPD.

## Decisão: Expo (React Native) + monorepo

| Opção | Prós | Contras | Decisão |
|-------|------|---------|---------|
| **Expo / React Native** | Lojas (App Store / Play), áudio nativo, push, TypeScript, ecossistema React | UI não reutiliza Tailwind/Radix do web | **Escolhido** |
| Capacitor (WebView) | Reaproveita UI web | Gravação de áudio, performance, revisão nas lojas | Fase 2 apenas se necessário |
| PWA só | Zero loja | Sem presença oficial nas stores, limitações iOS | Complemento, não substituto |

O **Next.js permanece** como backend de aplicação (Server Actions, APIs, Prisma, IA). O mobile **não** chama Prisma nem Service Role; consome o mesmo Supabase Auth e as **API routes** já existentes (ou novas em `/api/mobile/*`).

## Estrutura do repositório

```
/
├── src/                    # App web Next.js (inalterado como raiz)
├── apps/mobile/            # Expo — App Store / Google Play
├── packages/shared/        # Schemas Zod, tipos, constantes (sem Next/DOM)
└── docs/MOBILE-ARCHITECTURE.md
```

### Pacote `@aievolui/shared`

Código **portável** (Node + React Native):

- Schemas Zod (evolução, validações de formulário)
- Tipos TypeScript
- Constantes (limites de plano quando forem extraídos)

**Não incluir:** `next/*`, `prisma`, `dompurify` (no RN usar sanitização no servidor).

### App `apps/mobile`

- **Auth:** `@supabase/supabase-js` + `expo-secure-store` (sessão JWT)
- **API:** `Authorization: Bearer <access_token>` nas rotas Next
- **Áudio:** `expo-av` (próxima fase) — espelha `/api/evolution` com FormData
- **Build lojas:** EAS Build (`eas.json` na fase de publicação)

## Autenticação web vs mobile

| Canal | Sessão | Servidor |
|-------|--------|----------|
| Web | Cookies Supabase (`@supabase/ssr`) | `createSupabaseServerClient()` |
| Mobile | JWT em Secure Store | `createSupabaseRequestClient(request)` — cookies **ou** Bearer |

Função unificada: `src/lib/supabase-request.ts` — usada nas API routes que o app mobile chama.

### Supabase (painel)

Adicionar redirect URLs para deep links do app, por exemplo:

- `aievolui://auth/callback`
- `exp://127.0.0.1:8081/--/auth/callback` (dev Expo)

Ver `apps/mobile/.env.example`.

## Contrato de API para o mobile

1. **Preferir** rotas REST já existentes com auth Bearer (`/api/evolution`, `/api/health`, etc.).
2. **Server Actions** não são invocáveis do React Native — para cada fluxo mobile, expor rota REST ou BFF em `/api/mobile/v1/...` com Zod + rate limit + checagem `userId`.
3. Manter **Prisma apenas no servidor**; nunca expor `SUPABASE_SERVICE_ROLE_KEY` no app.

### Ordem de implementação (roadmap)

| Fase | Entregável |
|------|------------|
| **0 (esta PR)** | Monorepo, `@aievolui/shared`, Expo scaffold, auth Bearer, tela login, doc |
| **1** | Lista de pacientes + ficha (APIs REST) |
| **2** | Nova evolução com gravação (`expo-av` → `/api/evolution`) |
| **3** | Agenda, documentos, push notifications |
| **4** | EAS Build, TestFlight, Play Internal Testing, deep links produção |
| **5** | Opcional: Google OAuth no mobile (mesmo escopo Drive que o web) |

## Segurança (LGPD)

- Tokens só em **Secure Store** (não AsyncStorage para access token)
- Certificado pinning: avaliar na fase 4
- Logs do app sem PII
- Mesmos rate limits do web (`checkRateLimit` por e-mail/userId)
- Conteúdo clínico sanitizado **no servidor** antes de persistir

## Desenvolvimento local

```bash
# Terminal 1 — web
npm run dev

# Terminal 2 — mobile
cd apps/mobile
cp .env.example .env
npm start
# Expo Go: escanear QR; API aponta para EXPO_PUBLIC_API_URL (ex. http://10.0.2.2:3000 no Android emulator)
```

## CI (futuro)

- `npm run typecheck` em `packages/shared` e `apps/mobile`
- EAS Build em branch `release/mobile-*`
- Não misturar deploy Vercel com build nativo no mesmo job

## Referências no código

- `src/lib/supabase-request.ts` — auth unificada
- `apps/mobile/src/lib/supabase.ts` — cliente Supabase RN
- `apps/mobile/src/lib/api.ts` — cliente HTTP com Bearer
- `packages/shared/src/evolution-artifacts.ts` — schemas compartilhados
