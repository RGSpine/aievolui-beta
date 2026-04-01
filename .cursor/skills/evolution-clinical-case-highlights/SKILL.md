---
name: evolution-clinical-case-highlights
description: >-
  Define tópicos principais do caso clínico (nível paciente), persistidos em
  Patient.clinicalCaseHighlights e gerados em updatePatientSummary. Usar ao
  editar o prompt do Gemini em src/app/actions/patient.ts, validação em
  src/lib/clinical-case-highlights.ts, ou UI do card na ficha do paciente.
  Gatilhos: tópicos do caso, clinical case highlights, patient card, bullets
  panorama clínico, updatePatientSummary.
---

# Clinical case highlights (paciente)

## Objetivo

Garantir que cada execução de **`updatePatientSummary`** extraia **tópicos sucintos do caso** (bullets de panorama clínico) a partir das últimas evoluções, alinhados ao JSON persistido em `Patient.clinicalCaseHighlights` (`{ v: 1, bullets: string[] }`).

## Definição operacional

**Tópico do caso** = factor ou eixo clínico **descritivo do estado e contexto do paciente**, útil como leitura rápida da ficha (o “o quê” do caso), **não** uma tarefa a cumprir.

Exemplos de conteúdo adequado:

- Diagnóstico ou eixo sindrómico principal **mencionado** nas evoluções.
- Comorbidades, fatores de risco ou limitações relevantes **citados** no histórico recente.
- Linha de tratamento ou intervenções em curso (sem redigir ordens operacionais tipo checklist).
- Objetivos terapêuticos globais **implícitos ou explícitos** no registro.
- Marcos temporais **só quando forem âncora do caso** (ex.: pós-operatório recente, início de fármaco).

Cada bullet: **uma frase curta**, linguagem profissional em português, **sem** numerização no texto (a UI numera).

## O que NÃO entra em `clinicalCaseHighlights`

- **Pontos de ação do profissional** (agendar, pedir exame, mensagem) → `Evolution.professionalActions`.
- **Orientações ao paciente** em linguagem leiga ou handout → `Evolution.patientHandout`.
- **Paráfrase do parágrafo** do resumo clínico sem valor acrescentado.
- Achados **não sustentados** pelo histórico fornecido (LGPD / segurança clínica).

## Formato de saída (contrato com o código)

Saída da LLM no fluxo `updatePatientSummary` (ver `src/app/actions/patient.ts`):

- Linha `TOPICOS:` seguida de **um array JSON** de strings (idealmente **uma linha**), **após** `RESUMO:` e **antes** de `METRICAS:`.
- **5 a 12** strings é o alvo do prompt; o código limita a **15** (`clinical-case-highlights.ts`) e **220** caracteres por bullet após sanitização.

## Sincronização obrigatória

Ao alterar esta definição, **atualizar em conjunto**:

1. O texto das tarefas/formato dentro do prompt de **`updatePatientSummary`** em [`src/app/actions/patient.ts`](../../../src/app/actions/patient.ts).
2. Este `SKILL.md`.

A skill orienta agentes e desenvolvedores; o texto em `patient.ts` é o que o **Gemini** executa em produção.
