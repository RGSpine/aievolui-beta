# Gates de CI — lint, tipos, testes e build

## Resumo das decisões

| Verificação | Onde roda | Bloqueia merge? | Observação |
|---|---|---|---|
| `tsc --noEmit` (`npm run typecheck`) | `.github/workflows/ci.yml` **e** build da Vercel | ✅ sim | Hoje: **0 erros**. É o gate real de tipos |
| Lint (`npm run lint:changed`) | `.github/workflows/ci.yml` | ✅ sim (só **erros**) | Baseline do repo já tem erros em arquivos não relacionados — ver abaixo |
| Testes (`npm run test:unit`) | `.github/workflows/ci.yml` | ✅ sim | `node --test` + tsx (o repo **não usa vitest**) |
| Build de produção (`next build --webpack`) | Vercel | ✅ no deploy | Preview e produção |
| Runtime (páginas) | Preview da Vercel | manual | Smoke test cobre o import dos módulos das páginas |

## Por que `ignoreBuildErrors` continua ligado (por ora)

`next.config.ts` tem `typescript: { ignoreBuildErrors: true }`. Isso **mascarou** o bug de produção de 17/11 (`ReferenceError: z is not defined` em `src/app/actions/profile.ts`): o arquivo era inválido mas o build passou.

Não removemos a flag nesta PR porque:

1. Foi introduzida para desbloquear deploys de uma base grande; removê-la muda o comportamento do build **da Vercel** de forma global e não relacionada ao bug.
2. Ela **não é o gate de tipos** — o gate é o `tsc --noEmit`, que roda no CI **antes** do build. Se `tsc` falhar, o merge é bloqueado, então nenhum `ReferenceError` de import chega à Vercel.
3. A baseline hoje passa no `tsc --noEmit` (0 erros). Assim que a validação do CI estiver verde por alguns deploys, remover a flag é um commit de uma linha (e o `next build` passa a também validar tipos).

Passo proposto (PR própria, após o CI estabilizar):

```diff
 const nextConfig: NextConfig = {
-  typescript: { ignoreBuildErrors: true },
   productionBrowserSourceMaps: false,
```

## Limitações conhecidas do gate de lint

`npm run lint` (`eslint .`) **falha na baseline** com ~37 erros, todos fora do escopo das páginas deste trabalho:

- `.cursor/skills/**` e `.agents/skills/**` — scripts `.cjs` com `require()`;
- `apps/mobile/**` — o app Expo tem lint próprio;
- `scripts/**` — utilitários com `require()`;
- erros do `react-hooks` (React Compiler) em páginas antigas (`stats`, `login`, `ThemeToggle`, …).

Por isso o CI usa `scripts/lint-changed.sh`: linta **apenas os arquivos alterados no PR** e falha só em erros. Warnings continuam visíveis no log.

## Referência

- Workflow: `.github/workflows/ci.yml`
- Script: `scripts/lint-changed.sh`
- Smoke de paridade com produção: `tests/unit/dashboard-pages-smoke.test.ts`
- Rede de proteção contra o bug original: `tests/unit/actions-import-safety.test.ts`
