# Agenda — Fase 5: Projeção financeira na agenda

**Status:** implementado.

## Objetivo

Resumo financeiro da **semana visível** na agenda, calculado a partir das marcações já carregadas (`priceCents`, `visitKind`, `status`, `confirmationStatus`).

Diferencia:

| Tipo | Contagem na projeção |
|------|----------------------|
| Consulta única / Retorno | **Caixa** — agendado (`SCHEDULED`) e realizado (`COMPLETED`) |
| Tratamento/plano | **Referência** — sessões e valor alocado por sessão; o pacote costuma já estar no financeiro na venda |

Canceladas são ignoradas.

## UI

`AgendaFinanceProjectionSummary` no cabeçalho do card da semana (`/dashboard/agenda`):

- A receber (consultas/retornos agendados)
- Realizado (consultas/retornos)
- Tratamento/plano na agenda (contagem + valor de sessões, com nota sobre receita já registrada)
- Aviso se há marcações amarelas (pendentes de confirmação)
- Link para `/dashboard/finances`

**Plano:** Starter+ (`canUseAgendaFinanceProjection`).

## Lógica

- `src/lib/agenda-finance-projection.ts` — `buildAgendaFinanceProjection(rows, weekStart, timezone)`
- Cálculo no cliente via `useMemo` sobre `appointments` da semana (sem rota API extra)

## Testes

```bash
npm run test:appointment-libs   # inclui agenda-finance-projection.test.ts
```

## Roadmap agenda

Fases 1–5 concluídas. Sync Google Calendar opcional permanece como evolução futura documentada nas fases anteriores.
