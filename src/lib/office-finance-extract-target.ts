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
FOCO DESTE PEDIDO: cadastro de SERVIÇO NO CATÁLOGO (tabela de preços, proposta comercial, PDF de serviços).
- recordType DEVE ser "catalog_service" se houver nome e/ou preço de serviço.
- Leia PDFs de tabela de preços linha a linha: extraia nome do serviço, valor em reais e descrição curta quando existir.
- professionalServiceGuess = nome do serviço; serviceDescriptionGuess = descrição; agreedAmountReais = valor padrão unitário.
- Se o PDF listar vários serviços, escolha o PRIMEIRO ou o mais evidente no áudio/imagem principal e resuma os restantes em narrativeSummaryPt.
`.trim();
    case "purchase":
      return `
FOCO DESTE PEDIDO: venda ao paciente (consulta única ou pacote).
- recordType DEVE ser "patient_sale" quando houver evidência de venda a paciente.
`.trim();
    case "standalone":
      return `
FOCO DESTE PEDIDO: lançamento avulso de receita ou despesa (sem venda de pacote/catálogo).
- recordType DEVE ser "standalone_transaction" para entradas/saídas gerais de caixa.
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
