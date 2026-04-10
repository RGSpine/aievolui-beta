/**
 * Tipos de documento clínico gerados por IA — chaves estáveis + rótulos PT-BR + instruções de layout/prompt.
 */

export const CLINICAL_DOCUMENT_TYPE_KEYS = [
  "PEDIDO_EXAMES",
  "RECIBO",
  "LAUDO",
  "PLANO_ALIMENTAR",
  "ATESTADO",
  "DECLARACAO_COMPARECIMENTO",
  "RELATORIO",
  "ENCAMINHAMENTO",
  "OUTRO",
] as const;

export type ClinicalDocumentTypeKey = (typeof CLINICAL_DOCUMENT_TYPE_KEYS)[number];

export const CLINICAL_DOCUMENT_TYPE_LABELS: Record<ClinicalDocumentTypeKey, string> = {
  PEDIDO_EXAMES: "Pedido de Exame",
  RECIBO: "Recibo",
  LAUDO: "Laudo clínico",
  PLANO_ALIMENTAR: "Plano alimentar",
  ATESTADO: "Atestado",
  DECLARACAO_COMPARECIMENTO: "Declaração de comparecimento",
  RELATORIO: "Relatório clínico",
  ENCAMINHAMENTO: "Encaminhamento",
  OUTRO: "Outro documento",
};

export function isClinicalDocumentTypeKey(
  v: string
): v is ClinicalDocumentTypeKey {
  return (CLINICAL_DOCUMENT_TYPE_KEYS as readonly string[]).includes(v);
}

/** Instruções de estrutura e tom (referência a documentos formais brasileiros; não substitui parecer legal). */
export function getClinicalDocumentPromptPack(type: ClinicalDocumentTypeKey): string {
  const commonBase = `
Regras gerais:
- Português brasileiro, tom formal de prontuário/documento profissional.
- Não invente dados clínicos que não estejam no material fornecido.
- Sem markdown (proibido *, **, #, - como bullet). Texto corrido e seções claras com títulos em MAIÚSCULAS numa linha própria.
- NÃO inclua data no corpo do documento (a data é inserida automaticamente no rodapé pelo sistema).
- NÃO inclua bloco de assinatura, nome do profissional, conselho ou número de registro (o rodapé com dados do profissional é gerado automaticamente pelo sistema).
- NÃO inclua saudações de encerramento como "Atenciosamente", "Cordialmente", "Sem mais" etc.
- O diagnóstico da ficha do paciente só deve ser mencionado se for clinicamente relevante ao conteúdo do texto-base fornecido pelo profissional. Se o diagnóstico registrado não tiver relação com o documento, omita-o.
- PROIBIDO no texto: rótulos isolados "PACIENTE" ou "IDADE" no topo (fora do bloco IDENTIFICAÇÃO DO PACIENTE), a frase "CONTEÚDO DO DOCUMENTO" ou qualquer título equivalente. O sistema não imprime cabeçalhos extra; o PDF mostra só o título do tipo de documento e depois o seu texto.
`;

  const patientIdentificationStart = `
- Comece o corpo com a secção "IDENTIFICAÇÃO DO PACIENTE" numa linha, depois linhas "Nome: ..." e "Idade: ..." (use nome e idade do contexto fornecido). Em seguida continue com o restante do documento.
`;

  const withPatientId = `${commonBase}${patientIdentificationStart}`;

  const packs: Record<ClinicalDocumentTypeKey, string> = {
    PEDIDO_EXAMES: `
${withPatientId}
Tipo: PEDIDO DE EXAME (o título no PDF segue o mesmo nome do tipo no menu: Pedido de Exame)
Estruture como solicitação formal: após IDENTIFICAÇÃO DO PACIENTE, justificativa clínica resumida, lista numerada de exames solicitados, urgência se mencionada. Não inclua bloco de assinatura.
`,
    RECIBO: `
${commonBase}
Tipo: RECIBO
Em RECIBO, NÃO inclua secção "IDENTIFICAÇÃO DO PACIENTE", nem nome ou idade do utente no documento (mesmo que constem no contexto). Estruture apenas: descrição do serviço/procedimento, valores se houver (por extenso quando aplicável), referência ao pagador só se o profissional tiver escrito isso explicitamente no rascunho. Não inclua data nem dados do emitente (inseridos automaticamente pelo sistema).
`,
    LAUDO: `
${withPatientId}
Tipo: LAUDO ou PARECER
Estruture: após IDENTIFICAÇÃO DO PACIENTE, introdução, método/materiais se aplicável, achados, discussão breve, conclusão ou impressão diagnóstica alinhada ao texto de entrada (sem afirmações não sustentadas).
`,
    PLANO_ALIMENTAR: `
${withPatientId}
Tipo: PLANO ALIMENTAR
Estruture: após IDENTIFICAÇÃO DO PACIENTE, objetivos, distribuição de macronutrientes se dados existirem, refeições sugeridas, hidratação, observações e restrições explícitas do utilizador.
`,
    ATESTADO: `
${withPatientId}
Tipo: ATESTADO
Estruture: após IDENTIFICAÇÃO DO PACIENTE, declaração objetiva de aptidão ou afastamento, período se mencionado, CID apenas se fornecido. Não inclua data nem identificação do profissional (inseridos automaticamente pelo sistema).
`,
    DECLARACAO_COMPARECIMENTO: `
${withPatientId}
Tipo: DECLARAÇÃO DE COMPARECIMENTO
Estruture: após IDENTIFICAÇÃO DO PACIENTE, declaração de que o paciente compareceu em data/horário, local se fornecido, finalidade da consulta/sessão em linha genérica se aplicável.
`,
    RELATORIO: `
${withPatientId}
Tipo: RELATÓRIO CLÍNICO
Estruture: após IDENTIFICAÇÃO DO PACIENTE, história resumida, avaliação, intervenções, evolução e recomendações conforme o conteúdo fornecido.
`,
    ENCAMINHAMENTO: `
${withPatientId}
Tipo: ENCAMINHAMENTO
Estruture: após IDENTIFICAÇÃO DO PACIENTE, destino/especialidade, motivo do encaminhamento, dados relevantes do caso, urgência se aplicável.
`,
    OUTRO: `
${withPatientId}
Tipo: DOCUMENTO CLÍNICO GERAL
Após IDENTIFICAÇÃO DO PACIENTE, adapte a estrutura ao conteúdo e ao propósito descrito pelo utilizador, mantendo formalidade e clareza.
`,
  };

  return packs[type];
}

/** Título central no PDF: alinhado ao rótulo do dropdown (CLINICAL_DOCUMENT_TYPE_LABELS), em maiúsculas. */
export function pdfTitleForDocumentType(type: ClinicalDocumentTypeKey): string {
  const map: Record<ClinicalDocumentTypeKey, string> = {
    PEDIDO_EXAMES: "PEDIDO DE EXAME",
    RECIBO: "RECIBO",
    LAUDO: "LAUDO / PARECER",
    PLANO_ALIMENTAR: "PLANO ALIMENTAR",
    ATESTADO: "ATESTADO",
    DECLARACAO_COMPARECIMENTO: "DECLARAÇÃO DE COMPARECIMENTO",
    RELATORIO: "RELATÓRIO CLÍNICO",
    ENCAMINHAMENTO: "ENCAMINHAMENTO",
    OUTRO: "DOCUMENTO CLÍNICO",
  };
  return map[type];
}
