# Observabilidade (MELT) – AI.Evolui

Este documento descreve os mecanismos de observabilidade implementados para **Métricas**, **Eventos**, **Logs** e **Traces** (MELT), e como evoluir para plataformas como Datadog, New Relic ou Dynatrace.

**Instalação:** rode `npm install` para instalar `@sentry/nextjs`. O logger (`src/lib/logger.ts`) não exige dependências extras.

---

## O que está implementado

### 1. **Logger estruturado** (`src/lib/logger.ts`)

- **Logs** estruturados com níveis: `debug`, `info`, `warn`, `error`.
- Em **produção**: saída em JSON com `timestamp`, `level`, `message` e `context`.
- Em **desenvolvimento**: saída legível no console.
- **Contexto** opcional: `traceId`, `spanId`, `userId`, `feature`, `durationMs` para correlacionar com traces e métricas.
- **Child logger**: `logger.child({ feature: "auth", userId })` para encadear contexto em uma requisição.

**Uso:**

```ts
import { logger } from "@/lib/logger";

logger.info("Usuário logou", { userId: "abc", feature: "auth" });
logger.error("Falha na API", { error: err.message, feature: "api/evolution" });

const reqLogger = logger.child({ feature: "evolution", userId: user.id });
reqLogger.info("Processando áudio");
reqLogger.error("Erro no Gemini", { durationMs: 1200 });
```

**Variável de ambiente:** `LOG_LEVEL` (opcional) – `debug` | `info` | `warn` | `error`. Em produção o padrão é `info`.

---

### 2. **Sentry** (erros + traces)

- **Erros**: captura automática de exceções no servidor (Server Components, middleware, API routes) e no cliente.
- **Traces**: amostragem de performance (10% em produção, 100% em dev).
- **Tunnel**: eventos enviados via `/monitoring` para evitar bloqueio por ad blockers.
- Ativo **somente** quando `NEXT_PUBLIC_SENTRY_DSN` está definido.

**Arquivos:**

- `src/instrumentation.ts` – carrega Sentry no servidor/edge e exporta `onRequestError`.
- `src/instrumentation-client.ts` – inicialização no browser.
- `src/sentry.server.config.ts` – config do servidor (Node).
- `src/sentry.edge.config.ts` – config do Edge Runtime.
- `app/global-error.tsx` – captura erros de render do App Router e envia ao Sentry.

**Variáveis de ambiente:**

| Variável | Obrigatório | Descrição |
|----------|-------------|-----------|
| `NEXT_PUBLIC_SENTRY_DSN` | Sim (para ativar) | DSN do projeto no Sentry |
| `SENTRY_ORG` | Não (build) | Org no Sentry (upload de source maps) |
| `SENTRY_PROJECT` | Não (build) | Projeto no Sentry |
| `SENTRY_AUTH_TOKEN` | Não (CI) | Token para upload de source maps |

**Instalação:** o pacote `@sentry/nextjs` já está em `package.json`. Rode `npm install`.

**Ativar Sentry:**

1. Crie uma conta em [sentry.io](https://sentry.io) e um projeto Next.js.
2. Copie o DSN (Settings → Client Keys).
3. No `.env` (e na Vercel): `NEXT_PUBLIC_SENTRY_DSN=https://...@....ingest.sentry.io/...`
4. (Opcional) Para source maps em produção: `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` no CI.

**CSP:** Com tunnel em `/monitoring`, o cliente não precisa de `connect-src` para Sentry. O middleware já exclui `/monitoring` do matcher.

---

## Mapeamento MELT

| Pilar | Onde | Ferramenta / Prática |
|-------|------|----------------------|
| **Métricas** | Performance, duração de operações | Sentry (traces/transactions), Vercel Analytics (se habilitado) |
| **Eventos** | Ações significativas (login, erro, etc.) | Sentry (breadcrumbs + eventos), `logger.info` com context |
| **Logs** | Fluxo da aplicação, debug, erros | `src/lib/logger.ts` (estruturado); enviar para Vercel Logs, Axiom ou Datadog depois |
| **Traces** | Requisições e chamadas entre serviços | Sentry (traces automáticos + spans); depois OTLP para Datadog/New Relic |

---

## Rastrear falhas entre “microserviços” (Supabase, Gemini, etc.)

- O app hoje é um monolito Next.js que chama **Supabase** (auth, DB, storage) e **Gemini** (IA).
- **Sentry** já correlaciona:
  - Erros de Server Components, API routes e middleware.
  - Performance de páginas e de chamadas automáticas.
- Para **traces distribuídos** (mesmo trace entre Next.js ↔ Supabase ↔ Gemini):
  - Sentry propaga `sentry-trace` em headers quando você usa `fetch` ou o cliente HTTP instrumentado.
  - Para Supabase/Gemini, usar **custom spans** nas Server Actions/API routes que chamam esses serviços e anotar com `traceId` do Sentry (ou do logger).

**Exemplo de span manual (após Sentry ativo):**

```ts
import * as Sentry from "@sentry/nextjs";

const result = await Sentry.startSpan(
  { name: "gemini.generateEvolution", op: "http.client" },
  async () => {
    return await generateEvolution(...);
  }
);
```

Assim, no Sentry você vê a árvore de transações/spans e consegue identificar em qual “serviço” (Next, Supabase, Gemini) a falha ou lentidão ocorreu.

---

## Usar Datadog, New Relic ou Dynatrace

Para trocar ou complementar o Sentry por uma dessas plataformas:

1. **OpenTelemetry (OTLP)**  
   Adicione o SDK do OpenTelemetry e exporte para o endpoint OTLP da plataforma (Datadog, New Relic e Dynatrace aceitam OTLP). Assim você mantém **uma** instrumentação e só muda o backend.

2. **Datadog**  
   - [Next.js + Datadog](https://docs.datadoghq.com/integrations/nextjs/) (APM + RUM).  
   - Ou: instrumentação OTLP no app e envio para o Agent Datadog (OTLP).

3. **New Relic**  
   - [Next.js com New Relic](https://docs.newrelic.com/docs/browser/new-relic-browser/browser-agent-spa-configuration/next-js-installation-browser-agent/).  
   - Ou: OTLP para o collector da New Relic.

4. **Dynatrace**  
   - OneAgent ou ingestão via OTLP.  
   - Documentação: [Dynatrace OTLP](https://docs.dynatrace.com/docs/setup-and-configuration/setup-on-oneagent/oneagent-api/opentelemetry/).

5. **Logs**  
   O `logger` em `src/lib/logger.ts` já emite JSON. Basta enviar a saída (stdout) para o agente de logs da plataforma (Datadog Agent, Fluent Bit, etc.) ou usar um serviço como Axiom, Better Stack (Logtail), ou o pipeline de logs da própria plataforma.

---

## Resumo

- **Logger**: pronto para uso e para integração com qualquer backend de logs (MELT – Logs/Eventos).
- **Sentry**: erros + traces, opcional via `NEXT_PUBLIC_SENTRY_DSN`; tunnel em `/monitoring`; sem push.
- **Próximos passos**: ativar Sentry com DSN; opcionalmente adicionar spans manuais em chamadas a Supabase/Gemini; no futuro, adicionar OTLP para Datadog/New Relic/Dynatrace sem reescrever a instrumentação.
