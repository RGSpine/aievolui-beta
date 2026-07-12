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

1. A constante **`EVOLUTION_ARTEFACTOS_PROMPT_BLOCK`** em `src/app/actions/ai.ts` — reutilizada em:
   - `generateEvolution` (áudio, só exames, merge de anexos)
   - `reviseEvolutionContent` (**Revisar com a IA** sobre texto digitado — mesmo garimpo de Pontos de Ação / Orientações)
2. Este `SKILL.md`.
3. O mapa do pipeline em [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md) (se mudar ficheiros ou ramos de `generateEvolution` / revisão).

Assim a Skill guia desenvolvedores e agentes no Cursor; o texto em `ai.ts` é o que o **Gemini** executa em produção.

### Fluxos que DEVEM extrair artefactos

| Entrada | Função | Notas |
|---------|--------|-------|
| Áudio (+/− anexos) | `generateEvolution` | Prompt com áudio |
| Só arquivo / laudo | `generateEvolution` (`promptExamsOnly`) | Já na UI `processExamsOnly` |
| Anexos + texto existente (merge) | `generateEvolution` (`promptDocumentFileMergeOnly`) | Inclui o bloco ARTEFACTOS |
| Texto digitado → «Revisar com a IA» | `reviseEvolutionContent` | Não inventar; garimpar conduta/evolução/exames mencionados |

Se a UI chamar revisão e **não** aplicar `applyEvolutionArtifactsFromApi` / equivalente no cliente, os artefactos voltam da API mas não aparecem na revisão.

## Checklist ao alterar esta feature

1. **Limites Zod** em [`src/lib/evolution-artifacts.ts`](../../../src/lib/evolution-artifacts.ts):
   - `professionalActionsStoredSchema`: `items: z.array(...).max(20)` — teto absoluto de itens por evolução.
   - `professionalActionItemSchema`: `type` até **80** chars, `rationale` até **2000**, `dueHint` até **200**, `priority` opcional.
   - `patientHandoutStoredSchema`: até **30** bullets de até **2000** chars (não confundir com action items).
   Mudou o teto no prompt? Mudar aqui também.
2. **Tipos válidos** do campo `type` (atualmente `schedule_exam | message | spreadsheet | referral | nutrition_plan | custom`) — se adicionar/remover, conferir UI (ícones/labels) e qualquer agrupamento por tipo em relatórios futuros.
3. **UI de revisão** — `reviewProfessionalActions` em [`src/app/dashboard/new-evolution/page.tsx`](../../../src/app/dashboard/new-evolution/page.tsx) controla a edição manual antes de salvar. Mexer no shape do item exige ajustar essa tela e a chave `EVOLUTION_ARTIFACTS_VERSION`.
4. **Versão dos artefactos** — `EVOLUTION_ARTIFACTS_VERSION` é a chave `v` no JSON persistido (`Evolution.professionalActions` e `Evolution.patientHandout`); bumping requer migração ou `parseAndSanitizeEvolutionArtifacts` retro-compatível.
5. **Sanitização de saída** — `sanitizeActionItem` corta espaços, remove `label` vazio e aplica truncamento; novas chaves no item devem passar por sanitização equivalente.
6. **Cross-skills** — separação `professionalActions` vs `patientHandout` é citada também em [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md) ("o que NÃO entra"). Mudar a fronteira exige sincronizar lá.
