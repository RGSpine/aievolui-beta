# Agenda — modelo unificado de serviço (Fases A + B)

Todo atendimento na agenda corresponde a um **serviço do catálogo** (`ProfessionalService`), alinhado ao financeiro.

## Fase A — linguagem e UX

- Campo principal **Serviço** (select do catálogo ativo).
- `visitKind` renomeado na UI para **Forma de cobrança**:
  - Avulso (1 sessão)
  - Retorno
  - Sessão de pacote vendido
- Painel de lote: **Gerar horários de pacote de serviço**.
- Subtítulos dos cards priorizam o **nome do serviço** em vez de rótulos genéricos.

## Fase B — persistência

- Coluna `Appointment.professional_service_id` → FK opcional para `ProfessionalService`.
- Migração: `20260618140000_appointment_professional_service`.
- Ao escolher serviço na UI → preenche valor com `defaultPriceCents`.
- Sessão de pacote → `professionalServiceId` vem da compra (`PatientServicePurchase`).
- Lote de pacote → cada marcação criada já inclui `professionalServiceId`.

## Resolução de preço (servidor)

Ordem em `resolveAppointmentMetaForWrite`:

1. Valor explícito enviado pelo formulário (`priceCents`).
2. Sessão de pacote → `allocatedPriceCents`.
3. Serviço selecionado → `defaultPriceCents` do catálogo.
4. Valor existente na marcação (edição).

## Financeiro

- **Avulso / retorno** com valor → receita ao marcar realizada (`FinancialEntrySource.AGENDA`).
- **Pacote** → receita na venda; agenda só consome sessão ao realizar.

## Duas vias de associação agenda ↔ financeiro

### 1) Catálogo na criação (automático)

Ao criar marcação por **voz/OCR** ou manualmente, se o profissional mencionar **nome ou valor** do serviço:

- A IA extrai `serviceNameGuess` e/ou `priceCents`.
- O servidor casa com `ProfessionalService` (`resolveCatalogServiceForAppointment`): nome primeiro, preço único no catálogo como fallback.
- A marcação guarda `professionalServiceId` e preço padrão do serviço.

### 2) FAB no card da agenda

No card da semana, **hover (desktop) ou toque (mobile)** em **Registrar no financeiro** abre ações flutuantes:

- **Entrada no caixa** — avulso/retorno com valor (marca realizada se necessário).
- **Venda avulsa (1 sessão)** — cria compra SINGLE + recebimento.
- **Vender pacote** — cria compra PACKAGE + recebimento.

Servidor: `registerAgendaAppointmentFinanceForUser` / action `registerAppointmentFinanceInAgenda`.

### Refinamentos do FAB

- **Nº de sessões** configurável (2–52) ao vender pacote.
- **Forma de pagamento** (PIX, dinheiro, cartão, transferência, outro) em todas as ações com recebimento.
- Após venda de pacote, a **1.ª sessão pendente** é vinculada automaticamente à marcação (`linkFirstPendingSessionFromPurchaseToAppointment`).

## Deploy

```bash
npx prisma migrate deploy
npx prisma generate
```
