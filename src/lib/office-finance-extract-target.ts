export type OfficeFinanceExtractTarget =
  | "auto"
  | "catalog"
  | "purchase"
  | "standalone"
  | "recurring";

export const OFFICE_FINANCE_EXTRACT_TARGETS = [
  "auto",
  "catalog",
  "purchase",
  "standalone",
  "recurring",
] as const satisfies readonly OfficeFinanceExtractTarget[];

export function parseOfficeFinanceExtractTarget(raw: unknown): OfficeFinanceExtractTarget {
  if (typeof raw === "string" && OFFICE_FINANCE_EXTRACT_TARGETS.includes(raw as OfficeFinanceExtractTarget)) {
    return raw as OfficeFinanceExtractTarget;
  }
  return "auto";
}

export function extractTargetPromptBlock(target: OfficeFinanceExtractTarget): string {
  switch (target) {
    case "catalog":
      return `
FOCO DESTE PEDIDO: cadastro de SERVIÇOS NO CATÁLOGO a partir de tabela de preços, proposta comercial ou PDF (consultas avulsas, planos de tratamento com N sessões, planos mensais).

recordType DEVE ser "catalog_service".

## Separação obrigatória (nome × valor × descrição)

1. **Nome** (professionalServiceGuess / name) — título curto, SEM valores monetários nem "à vista".
   ✅ "Plano de 12 Atendimentos", "Consulta de Quiropraxia Avulsa", "Plano Específico de Reabilitação de LCA"
   ❌ "Plano de 12 Atendimentos (R$ 1.440,00 à vista)" — preço NUNCA no nome.

2. **Valor** (agreedAmountReais / price) — número em reais do total **À VISTA** (consulta avulsa ou pacote completo).
   Ex.: PDF "À vista: R$ 1.440,00" → price: 1440 (nunca 0 nem null se o PDF mostra o preço).
   Plano mensal (ex. "R$ 600,00 mensais") → price: 600.

3. **Descrição** (serviceDescriptionGuess / description) — complementos que não são o nome nem o valor à vista:
   - preço por sessão quando existir (ex. "R$ 120,00 por sessão")
   - linha de **Crédito** com parcelas e juros (ex. "Crédito: até 3x de R$ 552,00.")
   Junte numa frase curta quando houver à vista + crédito.

4. **packageSessionsGuess** (opcional) — número de sessões em pacotes (4, 8, 12, 16, 24…).

## PDF com vários planos ou serviços

Devolva a chave **"services"** como array JSON — um objeto por plano/serviço visível no PDF.
Preencha também o **primeiro** item nos campos principais (professionalServiceGuess, agreedAmountReais, serviceDescriptionGuess).

Formato de cada elemento em services:
{ "name": "Plano de 4 Atendimentos", "price": 600, "description": "R$ 150,00 por sessão. Crédito: até 2x de R$ 345,00.", "packageSessionsGuess": 4 }

- NÃO inclua meta-texto sobre o documento ("O documento é uma tabela…"); só linhas reais de serviço/plano.
- NÃO resuma planos extras só em narrativeSummaryPt — liste TODOS em "services".
`.trim();
    case "purchase":
      return `
FOCO DESTE PEDIDO: venda ao paciente OU atualização de sessões de plano já existente.
- recordType DEVE ser "patient_sale" quando houver evidência de venda a paciente OU de baixa de sessões.
- saleActionGuess:
  • "new_sale" se o áudio criar/contratar/pagar um plano ou serviço novo (pode incluir sessões já feitas).
  • "mark_sessions_done" se só for marcar/atualizar sessões de um plano que já existe (ex.: "marcar como
    realizadas 08 de julho, 16 de julho"; "paciente realizou as sessões do plano nos dias 07, 09, 14… de julho").
- Se o áudio/texto disser que o paciente JÁ REALIZOU / JÁ FEZ sessões (ou sinónimos: "foram feitas",
  "sessões realizadas", "atendimentos concluídos", "já consumiu N", "marcar como realizadas"), preencha
  performedSessionDatesGuess com cada data mencionada e performedSessionsCountGuess com a quantidade.
  Aceite listas de dias + mês ("07, 09, 14 e 30 de julho"), "08 de julho", "21/07", etc.
  Sessões ainda por fazer NÃO entram nessa lista — só as já executadas.
- occurredDateGuess = data da CONTRATAÇÃO/pagamento do plano (não confundir com datas das sessões).
- paymentMethodGuess e installmentCountGuess: se o áudio citar PIX, dinheiro, crédito, débito ou "em Nx"/"parcelado
  em N vezes", preencha (CARD + installmentCountGuess para crédito parcelado).
`.trim();
    case "standalone":
      return `
FOCO DESTE PEDIDO: lançamento avulso de receita ou despesa (sem venda de pacote/catálogo).
- recordType DEVE ser "standalone_transaction" para entradas/saídas gerais de caixa.
- Gasto variável/imprevisto vale SÓ o mês civil da data (occurredDateGuess). Não invente recorrência.
`.trim();
    case "recurring":
      return `
FOCO DESTE PEDIDO: gasto fixo recorrente (aluguel, software, contador…).
- recordType DEVE ser "recurring_expense" quando houver despesa periódica.
- recurringNameGuess = nome (ex.: Aluguel); categoryGuess = categoria; agreedAmountReais = valor por período;
  frequencyGuess = WEEKLY | MONTHLY | YEARLY; anchorDayGuess = dia do mês (1-28) ou dia da semana (1=seg…7=dom) se semanal.
`.trim();
    default:
      return `
Inferir automaticamente o tipo mais adequado entre patient_sale, standalone_transaction, catalog_service, recurring_expense ou unclear.
`.trim();
  }
}
