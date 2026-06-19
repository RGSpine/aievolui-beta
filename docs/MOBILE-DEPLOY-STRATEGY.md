# Estratégia de deploy — mobile vs backend (web/PWA)

## Por que separar?

Um `git push` na `main` dispara **um deploy Vercel do Next.js inteiro**. O código em `apps/mobile/` **não entra** no build web, mas **todo** `src/`, `prisma/` e migrations **sim**.

| Risco se push único | Mitigação |
|---------------------|-----------|
| Migrations Prisma novas alteram DB em produção | Deploy faseado ou revisar migrations antes |
| Mudanças grandes na agenda/financeiro web | PR separado + smoke test web |
| API v1 mobile incompleta (404) | Deploy mínimo da API primeiro |

## Inventário do working tree (jun/2026)

### A) Só mobile (seguro para web — não altera build Next)

```
apps/mobile/**
```

### B) API v1 mobile — aditiva, baixo risco web

```
src/app/api/v1/evolution/save/
src/app/api/v1/patients/[patientId]/
src/server/services/evolution-save.ts
src/server/services/evolution-save.schemas.test.ts
src/lib/uploads/direct-upload.ts
src/lib/uploads/direct-upload.test.ts
package.json   # script test:api-v1 (se alterado)
```

Dependências parciais em arquivos compartilhados (commit com cuidado):

- `src/app/actions/patient.ts` — inclui `saveEvolution(..., { dbUserId })` **e** outras features (agenda hub). Preferir **PR dedicado** ou `git add -p`.
- `src/app/actions/patient.ts` — `getPatientDetails(..., { dbUserId })`

### C) Web + DB — alto impacto usuários web ativos

```
prisma/schema.prisma
prisma/migrations/202606*
src/app/dashboard/agenda/**
src/app/dashboard/finances/**
src/lib/fiscal/**
src/server/services/appointments.ts (grande diff)
… (dezenas de arquivos agenda/financeiro/fiscal)
```

**Não misturar C com A/B** sem testes web completos e plano de migration.

## Recomendação prática

### Fase 1 — Desbloquear mobile em produção (API)

Commit/push **B + mobile (A)**. Se `patient.ts` tiver diff misto, usar:

```bash
git add apps/mobile/
git add src/app/api/v1/evolution/save/
git add src/app/api/v1/patients/
git add src/server/services/evolution-save*
git add src/lib/uploads/direct-upload*
git add -p src/app/actions/patient.ts   # só hunks dbUserId / save / getPatientDetails
git commit -m "feat(api-v1): evolution save, patient detail, direct-upload bucket"
git push origin main
```

Validar após deploy (~3 min):

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://www.aievolui.com.br/api/v1/evolution/save
# Esperado: 401 (existe, não 404)
```

### Fase 2 — Paridade web (antes das lojas)

Implementar mobile + **API v1** seguindo [`docs/MOBILE-WEB-PARITY-MATRIX.md`](./MOBILE-WEB-PARITY-MATRIX.md) fases M2.6–M3.2. **Não** publicar nas lojas com MVP parcial se a meta de produto é paridade total.

### Fase 3 — Features web (agenda/fiscal em dev local)

Branch separada, migrations revisadas, smoke test PWA, depois merge.

## O que NÃO fazer

- `npm audit fix --force` em `apps/mobile` — sobe Expo 56 / RN 0.86 (quebra SDK 54).
- Push de migrations fiscais/agenda sem backup e sem testar dashboard web.
