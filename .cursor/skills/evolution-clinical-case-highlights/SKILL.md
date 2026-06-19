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

## Checklist ao alterar esta feature

1. **Limites em três lugares** — manter coerentes:
   - Prompt em `src/app/actions/patient.ts` pede **5–12** bullets.
   - Zod em [`src/lib/clinical-case-highlights.ts`](../../../src/lib/clinical-case-highlights.ts): `BULLETS_MAX_COUNT = 15`, `BULLET_MAX_LEN = 220`. Mexer aqui exige rever o número no prompt.
   - Sanitização (`sanitizeClinicalCaseHighlights`) faz `slice(0, BULLET_MAX_LEN)` por bullet via `sanitizeText` e remove vazios.
2. **Versão do JSON persistido** — `CLINICAL_CASE_HIGHLIGHTS_VERSION = 1` (literal Zod em `clinicalCaseHighlightsStoredSchema`). Bumping para `2` exige migração de dados em `Patient.clinicalCaseHighlights` **ou** parser retro-compatível antes do release.
3. **UI do card** na ficha do paciente — o componente que renderiza os bullets numerados deve usar `parseClinicalCaseHighlightsStored`; tocar nele quando a forma do JSON mudar (a UI numera; o texto da bullet **não** deve trazer numeração).
4. **Estilo** — bullets em pt-BR, linguagem profissional, frases curtas. Quem editar o prompt deve manter a definição operacional acima (panorama clínico, **não** tarefa).
5. **Cross-skill** — se mudar a fronteira "tópico do caso" vs "ação do profissional", rever também [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md).
6. **Hub paciente** — resumo alimenta o chat via [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md).
7. **Esta skill** — atualizar a "Definição operacional" e "O que NÃO entra" sempre que algum dos pontos acima mudar.
