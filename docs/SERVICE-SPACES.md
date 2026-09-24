# Espaços de Serviços — Consultório / Clínica

Sub-feature para planos com **múltiplos acessos simultâneos** (`CONSULTORIO`, `CLINICA`).  
Integra **Consultório Financeiro ↔ Agenda ↔ Pacientes ↔ Evoluções**.

## Problema

Clínicas e consultórios com equipe podem ter **unidades** ou **salas** (Pilates, Nutrição, Psicologia…) com catálogo, caixa e agenda distintos, administrados pelo mesmo titular — e ainda assim precisar de visão consolidada.

## Gate

| Flag | Quem |
|------|------|
| `canUseServiceSpaces` | **somente** `CONSULTORIO` \| `CLINICA` (espelha `planSupportsIntraUsers`) |
| Premium individual | **não** tem Espaços (usa caixa/agenda únicos) |

Limites soft: Consultório **8** espaços activos; Clínica **30**.

## Modelo

```
User (tenant)
 └── ServiceSpace (name, color, active, sortOrder)
      ├── ProfessionalService.serviceSpaceId?   // null = catálogo geral (visível em todos)
      ├── Appointment.serviceSpaceId?
      ├── PatientServicePurchase.serviceSpaceId? // herdado do serviço / escolha na venda
      ├── FinancialTransaction.serviceSpaceId?
      └── RecurringExpense.serviceSpaceId?
```

- **Cor:** HEX `#RRGGBB` (mesma validação de Intra User).
- **Visão «Todos»:** filtros `serviceSpaceId` omitido → agrega todos os espaços + gerais.
- **Visão por espaço:** filtra lançamentos/catálogo/agenda desse `id` (+ serviços gerais se aplicável).

## RBAC

| Papel | Espaços |
|-------|---------|
| ADMIN | CRUD espaços, ver Todos / por espaço, catálogo por espaço |
| MEMBER | Escolhe espaço ao marcar agenda / registar entrada; só leitura da lista de espaços |

## Agenda — distinção visual e marcação

Prioridade de cor no card:

1. Barra esquerda: **cor do Espaço** (se definido)
2. Chip / ponto: **cor do Intra User** (quem atende)
3. Fallback: cor do paciente (como hoje)

- **Mesmo cadastro:** criar espaço em Financeiro → Configurar já o disponibiliza na Agenda (`listServiceSpaces`). Não há sync separado.
- **ADMIN:** cria/desactiva espaços (só em Configurar do financeiro).
- **MEMBER e ADMIN:** escolhem o subespaço em cada marcação (`AgendaAppointmentMetaFields` → `Appointment.serviceSpaceId`).
- **Filtro de visão:** switcher Todos / por espaço no topo da Agenda (`aievolui_agenda_space_view`); ao filtrar, nova marcação pré-seleciona esse espaço.
- Voice intake (`scheduling-booking`): herda `serviceSpaceId` do serviço do catálogo ou da compra do pacote.

## Evolução / venda

- Marcação com `serviceSpaceId` → receita ao COMPLETED herda o espaço.
- Venda na ficha **e** em Registrar: selector de espaço (filtra catálogo); `purchase.serviceSpaceId` + INCOME herdam.
- Lançamento avulso (entrada/despesa) em Registrar: selector de espaço → `FinancialTransaction.serviceSpaceId`.
- **Agente Financeiro**: cartão de confirmação inclui selector de espaço (income/expense/venda/fixo).
- Despesas fixas: selector no painel de recorrentes; materialização copia o espaço.
- Evolução ligada a marcação: herda via appointment (sem FK própria na Evolution nesta fase).

## Analisar (caixa por espaço)

- `FinanceSpaceSwitcher`: Todos | cada espaço.
- Relatório de período e extrato passam `serviceSpaceId`.
- Visão de um espaço inclui também lançamentos **Gerais** (`serviceSpaceId` null), para não esconder custos compartilhados.

## Fiscal

NFS-e / Receita Saúde continuam no **titular** (CNPJ/CPF único). Espaço é dimensão analítica de caixa, **não** emitente fiscal separado.

## Ficheiros

| Área | Path |
|------|------|
| Gate / cores / limites | `src/lib/service-spaces/*` |
| Actions | `src/app/actions/service-spaces.ts` + FKs em `clinic-finances.ts` / appointments |
| UI financeiro | `FinanceSpaceSwitcher`, painel configurar espaços |
| UI agenda | selector + badge no card |
| UI paciente | selector em `PatientServicesPanel` |
