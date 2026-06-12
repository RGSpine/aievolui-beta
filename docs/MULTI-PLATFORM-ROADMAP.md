# Roadmap multi-plataforma — AI.Evolui

Este documento descreve a estratégia para escalar o produto web (SaaS) para **PWA**, **apps nativos** (Play Store / App Store) e **desktop MCP**, mantendo **uma única fonte de verdade** no backend (Prisma + Postgres + Supabase Storage) e **login unificado**.

## Princípios inegociáveis

1. **Web/SaaS atual continua funcionando** — mudanças são aditivas; Server Actions e cookie auth permanecem.
2. **Segurança LGPD** — isolamento por `userId` em toda leitura/escrita clínica; rate limit; sem vazar PII em logs.
3. **Assinatura só na web** — apps mobile/desktop **reconhecem** o plano; não vendem in-app (política Apple/Google).
4. **Online-first na v1** — sem sync offline de dados clínicos na primeira entrega.
5. **Desktop MCP** — conecta ao Claude/MCP **do próprio usuário** (API key própria ou plano repassado pela plataforma).

## Arquitetura alvo

```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  Web SaaS   │  │    PWA      │  │ Mobile app  │  │ Desktop MCP │
│ Server Act. │  │  (mesmo web)│  │ Bearer JWT  │  │ Bearer JWT  │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │                │
       └────────────────┴────────────────┴────────────────┘
                                │
                    ┌───────────▼───────────┐
                    │  Camada de serviços   │
                    │  src/server/services  │
                    └───────────┬───────────┘
                                │
                    ┌───────────▼───────────┐
                    │ Prisma + Postgres     │
                    │ Supabase Auth/Storage │
                    └───────────────────────┘
```

## Fase 0 — Fundações (concluída para deploy)

### Serviços compartilhados

| Serviço | Caminho |
|---------|---------|
| Pacientes | `src/server/services/patients.ts` |
| Perfil/plano | `src/server/services/user-profile.ts` |
| Evoluções | `src/server/services/evolution-process.ts`, `evolution-jobs.ts` |
| Agenda | `src/server/services/appointments.ts` |
| Documentos | `src/server/services/clinical-documents.ts`, `clinical-documents-generate.ts` |

### Endpoints v1

| Método | Rota | Auth | Uso |
|--------|------|------|-----|
| GET | `/api/v1/health` | Não | Health check |
| GET | `/api/v1/me` | Sim | Perfil + plano + billing web-only |
| GET | `/api/v1/patients` | Sim | Lista pacientes |
| POST | `/api/v1/evolution` | Sim | Gera evolução (FormData) |
| GET | `/api/v1/evolution/jobs/:jobId` | Sim | Polling job assíncrono |
| GET | `/api/v1/agenda/appointments?start=&end=` | Sim | Marcações no intervalo |
| GET | `/api/v1/agenda/patients` | Sim | Pacientes (picker agenda) |
| POST | `/api/v1/agenda/appointments` | Sim | Criar marcação (JSON) |
| PATCH | `/api/v1/agenda/appointments/:id` | Sim | Atualizar marcação |
| POST | `/api/v1/agenda/appointments/:id/cancel` | Sim | Cancelar marcação |
| GET | `/api/v1/documents/types` | Não | Tipos de documento |
| GET | `/api/v1/documents/quota` | Sim | Quota mensal IA |
| GET | `/api/v1/documents/templates` | Sim | Modelos do profissional |
| POST | `/api/v1/documents/generate` | Sim | Gerar PDF clínico (JSON) |

> **Deploy:** rotas `/api/v1/*` só respondem após deploy. Em produção sem deploy → **404**.

### Teste local

```bash
npm run dev
# outro terminal:
npm run test:api-v1-local
# com sessão:
curl -sf -b cookies.txt http://localhost:3000/api/v1/me | jq
```

### Pós-Fase 0 (backlog)

- [ ] Upload direto Supabase Storage via signed URL (áudio/exames)
- [ ] Revisar RLS Postgres (`docs/SECURITY-ASSESSMENT-RLS.md`)
- [ ] Testes de integração automatizados das rotas v1

## Fase 1 — PWA

- [x] `public/manifest.webmanifest` + metadata no layout
- [x] Service worker online-first (`public/sw.js` — cache só assets estáticos, nunca `/api/*`)
- [x] Ícones dedicados 192/512/maskable/apple (`public/icons/`)
- [x] Banner de instalação (`PwaInstallBanner` — Android prompt nativo, iOS guia modal)
- [x] Tutoriais `/como-baixar-app` (Android, iOS, desktop)
- [x] Fixes mobile iOS: gravação (`media-recorder-safe`), MIME áudio, PDF via Blob
- [x] Screenshots no manifest (`public/icons/screenshots/` — `npm run pwa:screenshots`)
- [x] Touch targets ≥44px em banner e controles críticos de gravação
- [ ] Smoke test final assinado em produção — ver [`docs/PWA-SMOKE-TEST.md`](./PWA-SMOKE-TEST.md)

**Comandos úteis**

```bash
npm run pwa:icons
npm run pwa:screenshots
npm run pwa:test   # build local + :3001 com banner/SW
```

## Fase 2 — Mobile nativo (lojas)

- Stack sugerida: **Expo (React Native)** consumindo `/api/v1`
- Billing: link para `https://www.aievolui.com.br/dashboard/planos` (campo `billing.subscriptionUrl` em `/api/v1/me`)
- Beta: TestFlight + Play Internal Testing → Product Hunt
- Compliance: política de privacidade, exclusão de conta in-app, data safety (saúde)

## Fase 3 — Desktop "Cowork MCP"

- Host local (Tauri ou Electron) + MCP do usuário
- Auth Bearer contra `/api/v1`
- **Não** armazenar chaves LLM em texto plano — Keychain/OS credential store
- Plugins com sandbox e auditoria de acesso a dados clínicos
- Proxy opcional de LLM repassado pela plataforma (fase posterior)

## Fase 4 — Operação contínua

- Versionamento semver da API (`meta.apiVersion` + depreciação documentada)
- CI: web (Vercel) + mobile (EAS) + desktop (assinatura)
- Métricas por plataforma (Sentry tags: `client=web|pwa|ios|android|desktop`)

## Checklist de segurança por release

- [ ] Toda rota v1 com `requireApiV1Auth` + rate limit
- [ ] Queries clínicas sempre filtradas por `userId` / ownership helper
- [ ] Zod em todo body/FormData de POST
- [ ] `sanitizeText` antes de persistir texto longo
- [ ] Nunca expor `SUPABASE_SERVICE_ROLE_KEY` no cliente
- [ ] Logs sem PII (email truncado, sem tokens)

## Impacto zero na web atual

- Server Actions **não foram removidas** — apenas `getMyPatients` passou a chamar o serviço compartilhado (mesmo resultado).
- Cookie auth inalterado no `proxy.ts` e `createSupabaseServerClient`.
- Novas rotas em `/api/v1/*` são **opt-in**; nenhuma rota existente foi alterada.
