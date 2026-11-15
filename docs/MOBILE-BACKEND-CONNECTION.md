# Como o app mobile fala com o backend (Prisma + Supabase)

> Resposta curta: o app **não** fala com o Postgres. O app fala com **Supabase Auth** (só login)
> e com a **API v1 do Next.js na Vercel**, que usa **Prisma** para chegar ao Postgres do Supabase.
> É o mesmo backend da web — não existe segundo backend para mobile.

## 1. Diagrama

```
┌────────────────────────────┐
│ App Expo (iOS/Android)     │
│  apps/mobile               │
└──────────┬─────────────────┘
           │ (1) login: email/senha ou Google
           ▼
┌────────────────────────────┐        JWT (access_token)
│ Supabase Auth              │──────► guardado no SecureStore
│ (só identidade)            │        (chunked, LGPD)
└────────────────────────────┘
           │ (2) Authorization: Bearer <JWT>
           ▼
┌─────────────────────────────────────────────┐
│ Next.js (Vercel) — /api/v1/*                │
│  · valida JWT (Supabase getUser)            │
│  · rate limit (Upstash / memória)           │
│  · regras de plano, RBAC, Zod               │
└──────────┬──────────────────────────────────┘
           │ (3) Prisma Client (SERVICE_ROLE no servidor)
           ▼
┌────────────────────────────┐
│ Supabase Postgres          │
│ pooler: aws-…:6543 (pgbouncer) │
│ DIRECT_URL :5432 (migrations)  │
└────────────────────────────┘
```

## 2. O que o app pode e não pode

| Permitido no app | Proibido no app |
|---|---|
| `supabase.auth.signInWithPassword` / OAuth | `SUPABASE_SERVICE_ROLE_KEY` |
| `supabase.auth.getSession` / refresh | `DATABASE_URL` / `DIRECT_URL` |
| `fetch` para `EXPO_PUBLIC_API_BASE_URL` com Bearer | Prisma Client no dispositivo |
| `EXPO_PUBLIC_SUPABASE_URL` + `ANON_KEY` | REST direto às tabelas clínicas |

Motivo: dados clínicos (LGPD). Toda leitura/escrita passa por Server Actions / rotas `/api/v1`
que aplicam autenticação, escopo de paciente, plano e auditoria.

## 3. Variáveis de ambiente

### App (`apps/mobile/.env`, podem ser públicas)
```
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
EXPO_PUBLIC_API_BASE_URL=https://www.aievolui.com.br/api/v1
```
Nunca prefixar `NEXT_PUBLIC_`/`EXPO_PUBLIC_` em chaves de servidor.

Esses valores entram no **bundle** do app (build-time) — `.env` local só serve para o
Metro/dev. Para EAS Build, os mesmos nomes estão como **EAS env vars do projeto**
(`plaintext`, escopos `production`, `preview`, `development`):

```bash
cd apps/mobile
npx eas-cli@latest env:list --environment production   # nomes
npx eas-cli@latest env:exec production 'node -e "console.log(!!process.env.EXPO_PUBLIC_API_BASE_URL)"'
```

Estado (2026-11-15): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` e
`EXPO_PUBLIC_API_BASE_URL` criados em `@rgspine/aievolui` e resolvem corretamente no
ambiente `production`.

### Servidor (Vercel + `.env` local)
```
SUPABASE_URL / SUPABASE_ANON_KEY          # validar Bearer
SUPABASE_SERVICE_ROLE_KEY                 # só server actions privilegiadas
DATABASE_URL   # pooler :6543 (tempo de execução)
DIRECT_URL     # :5432 (prisma migrate deploy no build)
```

## 4. Contrato das rotas v1

Sucesso:
```json
{ "ok": true, "data": { ... }, "meta": { "apiVersion": "1.0.0" } }
```
Erro:
```json
{ "ok": false, "error": { "code": "UNAUTHORIZED", "message": "…" }, "meta": { … } }
```

Códigos que o app já trata (`apps/mobile/lib/api-client.ts`):
`UNAUTHORIZED`, `INVALID_TOKEN`, `ACCOUNT_BLOCKED`, `ACCESS_LIMIT_EXCEEDED`,
`CHECKOUT_REQUIRED`, `RATE_LIMITED` (429).

Headers obrigatórios/opcionais:
- `Authorization: Bearer <JWT>` — sempre
- `x-device-id` — sessão de dispositivo (teto de aparelhos por plano)
- `x-health-profile-id` — perfil ativo do Mapa de Saúde (dependentes)
- `X-Intra-User-Id` / `X-Intra-User-Pin` — equipe Consultório/Clínica

## 5. Como adicionar uma função nova (fluxo obrigatório)

1. **Server Action** reutilizável em `src/app/actions/*` (lógica + Zod + escopo).
2. **Rota v1** fina em `src/app/api/v1/.../route.ts`:
   ```ts
   const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/x");
   if (!auth.ok) return auth.response;
   const parsed = Schema.safeParse(await request.json());
   if (!parsed.success) return apiV1Error("INVALID_INPUT", firstZodError(parsed.error), 400);
   return apiV1Ok(await doThing(auth.ctx, parsed.data));
   ```
3. **Cliente** em `apps/mobile/lib/api-client.ts` usando `apiFetch`.
4. **Ecrã** Expo Router consumindo o cliente.
5. `npx tsc --noEmit` + commit + deploy Vercel + smoke `curl` (esperar 401, não 404).

## 6. Verificar que o backend está ligado

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://www.aievolui.com.br/api/v1/health   # 200
curl -s -o /dev/null -w "%{http_code}\n" https://www.aievolui.com.br/api/v1/me       # 401
curl -s -o /dev/null -w "%{http_code}\n" https://www.aievolui.com.br/api/v1/whoami   # 401
```
- `200` com `{ database: "connected" }` → Prisma chega ao Postgres.
- `401` → rota existe e exige login.
- `404` em HTML → **não deployada** (foi a causa do bug de login).

## 7. Banco: local vs remoto

| Ambiente | Como aponta | Migrations |
|---|---|---|
| Vercel produção | `DATABASE_URL` (pooler) | `prisma migrate deploy` no build (`vercel.json`) |
| WSL dev | `.env` local → **mesmo** Supabase | `npm run db:migrate:deploy` |
| Mobile | não acede | — |

Verificação de drift feita em 2026-11-15: `careContext`, `PendingAction` e enum
`HealthTaskType.VACCINE` já existem no Postgres remoto.

## 8. Segurança (checklist)

- [x] `SERVICE_ROLE_KEY` só no servidor
- [x] JWT validado em cada rota (`supabase.auth.getUser`)
- [x] Rate limit por utilizador/rota
- [x] Zod em todo body
- [x] Escopo de paciente (`x-health-profile-id` validado no servidor)
- [x] `apps/mobile/.env` no `.gitignore`
- [x] EAS env vars para os `EXPO_PUBLIC_*` (production/preview/development)
- [ ] Revogar `EXPO_TOKEN` que apareceu em terminal

## 9. Referências

- `apps/mobile/lib/config.ts` · `auth.ts` · `api-client.ts`
- `src/lib/api-v1/response.ts` · `src/lib/auth/request-auth.ts`
- `docs/MOBILE-WEB-PARITY-MATRIX.md` · `docs/MOBILE-PUBLISH-STATUS.yaml`
