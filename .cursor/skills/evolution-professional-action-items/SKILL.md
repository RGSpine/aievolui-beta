---
name: evolution-professional-action-items
description: >-
  Define Professional Action Items extraídos de evoluções clínicas (áudio, anexos,
  texto). Usar ao editar prompts do Gemini em src/app/actions/ai.ts, fluxos de
  nova evolução, patientHandout vs professionalActions, ou ao rever
  src/lib/evolution-artifacts.ts. Gatilhos: action items, pontos de ação, checklist
  profissional, extrair tarefas da conduta, handout paciente, artefactos evolução.
---

# Professional Action Items (evolução)

## Objetivo

Garantir que cada geração de evolução **garimpe e extraia** pontos de ação **para o profissional**, a partir do material base (áudio interpretado, arquivos anexados e texto da evolução), alinhado ao JSON persistido em `Evolution.professionalActions`.

## Definição operacional

**Action item (profissional)** = informação implícita ou explícita que descreve uma **ação prescrita, recomendada ou acordada** a cumprir **no presente** ou **no futuro próximo**, do ponto de vista do **trabalho do profissional** (o que ele deve lembrar, agendar, solicitar, documentar, acompanhar ou delegar no fluxo de cuidado).

Exemplos de sinais linguísticos ou conteúdo:

- Presente: “paciente deve realizar exercício X **duas vezes por semana**”; “seguir **plano alimentar** / receita”; “iniciar **mobilização** conforme protocolo”.
- Futuro: “**marcar retorno** em …”; “**iniciar** atividade Y na próxima sessão”; “**solicitar** que o paciente **relate** acontecimentos / sintomas”; “**encaminhar** para …”; “**solicitar exame** …”; “**registrar** em prontuário / planilha”; “**enviar** mensagem / feedback à equipe”.

Cada item deve ser **uma ação verificável ou rastreável** (não um resumo genérico da consulta).

## Fontes de evidência (ordem de garimpo)

1. **Áudio** — transcrição / interpretação: condutas faladas, compromissos, orientações ao paciente que implicam **dever de seguimento pelo profissional**.
2. **Arquivos** (PDF, imagem de laudo) — quando recomendam **próximo passo clínico-administrativo** (pedir exame, correlacionar, reavaliar, repassar ao paciente).
3. **Texto da evolução** — campos `conduta`, `technicalTranscription`, `transcricao_corrigida` e secções de análise de exames: extrair ações **implícitas** na conduta escrita.

Se a mesma ação aparece em mais de uma fonte, **deduplicar** num único `professionalAction` com `label` claro.

## O que NÃO entra em `professionalActions`

- Texto pensado **para o paciente ler** (cuidados domiciliares, sinais de alerta, adesão em linguagem leiga) → usar `patientHandoutBullets` / `patientHandoutSummary`.
- **Relato só de história** ou achados passados **sem** próximo passo para o profissional.
- **Diagnóstico ou impressão clínica** isolados sem ação associada.
- Inventar tarefas **sem base** no material fornecido (LGPD / segurança clínica).

## Formato de saída (contrato com o código)

A resposta JSON da LLM deve incluir as chaves documentadas em [`src/app/actions/ai.ts`](../../../src/app/actions/ai.ts) e validadas por [`src/lib/evolution-artifacts.ts`](../../../src/lib/evolution-artifacts.ts):

- `hasProfessionalActions`: `true` quando existir **pelo menos um** item concreto; evitar omitir itens por “economia” de tokens quando há base no material.
- `professionalActions`: array de objetos com:
  - `label` (curto, imperativo ou nominal claro),
  - `type`: um de `schedule_exam` | `message` | `spreadsheet` | `referral` | `nutrition_plan` | `custom` (ou equivalente até 80 caracteres),
  - `rationale` (opcional),
  - `priority`: `low` | `medium` | `high` (opcional),
  - `dueHint` (opcional, ex.: “em 2 semanas”, “na próxima consulta”).
- Máximo **20** itens (limite Zod). **Nunca** duplicar o texto de `patientHandoutBullets` em `professionalActions`.

## Sincronização obrigatória

Ao alterar esta definição, **atualizar em conjunto**:

1. A constante **`evolutionArtefactosPromptBlock`** (função `generateEvolution`) em `src/app/actions/ai.ts`, reutilizada nos dois modos de prompt — manter o texto alinhado a esta skill.
2. Este `SKILL.md`.
3. O mapa do pipeline em [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md) (se mudar ficheiros ou ramos de `generateEvolution`).

Assim a Skill guia desenvolvedores e agentes no Cursor; o texto em `ai.ts` é o que o **Gemini** executa em produção.
