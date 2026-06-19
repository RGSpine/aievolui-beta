# Agenda — Receita automática (consulta/retorno)

**Status:** implementado.

## Fluxo para o profissional

### Consulta única ou retorno (ex.: André, R$ 200)

1. Crie a marcação com **tipo** e **valor** no formulário da agenda.
2. Atenda o paciente.
3. Clique **Marcar realizada** (ou salve evolução vinculada ao slot).
4. O sistema registra **automaticamente** uma entrada no financeiro (`FinancialTransaction`, source `AGENDA`), idempotente por marcação.

Não precisa abrir o financeiro nem usar o painel de tratamento/plano.

### Tratamento/plano (pacote)

1. Registe a **venda do pacote** no financeiro (receita na venda).
2. Use **Gerar marcações do tratamento/plano** para criar os horários na agenda.
3. Ao marcar realizada, debita a sessão pendente — **não duplica** receita no caixa.

## Técnico

- `src/lib/finance/appointment-income.ts` — `registerAppointmentCashIncome`, `runAppointmentCompletionFinanceEffects`
- `FinancialTransaction.appointmentId` (único) + enum `FinancialEntrySource.AGENDA`
- Migração: `20260618120000_appointment_financial_income`

## Testes

```bash
npx tsx --test src/lib/finance/appointment-income.test.ts
```
