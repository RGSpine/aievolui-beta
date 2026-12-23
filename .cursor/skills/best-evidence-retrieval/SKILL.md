---
name: best-evidence-retrieval
description: Use sempre que precisar fundamentar uma conduta, tranquilizar ou alertar um paciente com evidência científica. Define a escada de força de evidência, o filtro normativo do PubMed e a regra de que evidência ancora conduta mas não sobrescreve o que aconteceu com o paciente.
---

# Busca da melhor evidência disponível

Esta skill não inventa um processo novo: ela documenta o que **já está implementado**
e valida o uso. O código é a fonte da verdade — se divergir, o código vence.

## 1. Escada de força (o que pode ancorar conduta)

| Nível | Tipo de estudo            | Peso | Serve de âncora? |
|-------|---------------------------|------|------------------|
| 1     | Guideline / diretriz      | 0.95 | Sim              |
| 2     | Meta-análise              | 0.90 | Sim              |
| 3     | Revisão sistemática       | 0.88 | Sim              |
| 4     | RCT, coorte, case report  | —    | Não (contexto fraco) |
| 5     | Consensus (síntese 3rd)   | 0.75 | Parcial          |
| 6     | Perplexity sem tipo       | 0.40 | Não              |

Fonte: `src/lib/clinical-chat/source-weights.ts` →
`classifyEvidenceKind`, `weightForEvidenceKind`, `weightForCitation`.

## 2. Filtro normativo do PubMed

`buildPubMedQueryTerm` (`src/lib/clinical-chat/evidence-pubmed.ts`) restringe a
busca a:

```
(practice guideline[pt] OR systematic review[pt] OR meta-analysis[pt] OR guideline[pt])
```

Ligado por padrão. Desligar só para calibração:
`CLINICAL_CHAT_EVIDENCE_QUALITY_FILTER=false`.

**Consequência de ligar:** recall cai (menos resultados) e precisão sobe (o que
vem pode ancorar conduta). Se a busca voltar vazia, **não** relaxe o filtro na
resposta — diga que não há evidência de alto valor para o caso e responda com o
que existe do paciente. "Sem evidência de alto valor" é uma resposta legítima.

## 3. Ordenação de citações

`searchClinicalEvidence` aplica `sortCitationsByEvidenceStrength` antes de
devolver. O guideline é sempre `[1]`. Nunca reordene manualmente na resposta —
o número da citação precisa bater com o que o leitor vê na lista.

## 4. Regra de ouro (não negociável)

- Evidência ancora **o que deve ser feito**. Ela não sobrescreve **o que
  aconteceu** com este paciente (consulta, evolução, laudo).
- Se a diretriz contradiz a conduta do profissional, **aponte a divergência**;
  não corrija a conduta sozinho.
- Toda afirmação de conduta cita a referência numerada. Sem número, é opinião.

## 5. Quando NÃO buscar

- Pergunta sobre o próprio paciente que já tem resposta no prontuário/consulta.
- Sinal de alarme ativo: primeiro a trava do `red-flag-detector`, depois
  qualquer outra coisa. Evidência não substitui urgência.
- Busca já feita nesta conversa para a mesma pergunta (há cache em
  `evidence-cache.ts`).

## 6. Como validar que a evidência é a melhor disponível

Antes de usar, confira:

1. `studyType` classificado por `classifyEvidenceKind` (não é null)?
2. Ano ≥ `CLINICAL_CHAT_PUBMED_YEAR_MIN` (padrão 2010)?
3. População humana (`humans[MeSH Terms]` já no termo)?
4. A recomendação da diretriz é sobre **esta** condição e **esta** faixa etária?
   Se não der para confirmar pelo título/snippet, trate como contexto, não âncora.

## 7. Anti-padrões

- Promover RCT isolado a diretriz porque "é o único que achei".
- Citar Perplexity sem tipo de estudo como se fosse guideline.
- Usar evidência para contradizer o profissional que atendeu o paciente.
- Relaxar o filtro normativo silenciosamente para "ter algo para citar".
