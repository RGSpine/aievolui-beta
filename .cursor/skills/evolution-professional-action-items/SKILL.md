---
name: evolution-professional-action-items
description: >-
  Define Professional Action Items, patientHandout e medicationsAndSupplements
  extraídos de evoluções clínicas (áudio, anexos, texto). Usar ao editar prompts
  do Gemini em src/app/actions/ai.ts, fluxos de nova evolução, Continuar da última
  / copyLast (texto + queixa/diagnóstico/conduta + exames + artefactos), ou ao
  rever src/lib/evolution-artifacts.ts e evolution-copy-draft.ts.
  Gatilhos: action items, pontos de ação, checklist profissional, handout paciente,
  medicamentos, suplementos, artefactos evolução, continuar da última.
---

# Professional Action Items (evolução)

## Objetivo

Garantir que cada geração de evolução **garimpe e extraia** pontos de ação **para o profissional**, a partir do material base (áudio interpretado, arquivos anexados e texto da evolução), alinhado ao JSON persistido em `Evolution.professionalActions`.

## Definição operacional

**Action item (profissional)** = informação implícita ou explícita que descreve uma **ação prescrita, recomendada ou acordada** a cumprir **no presente** ou **no futuro próximo**, do ponto de vista do **trabalho do profissional** (o que ele deve lembrar, agendar, solicitar, documentar, acompanhar ou delegar no fluxo de cuidado).

Exemplos de sinais linguísticos ou conteúdo:

- Presente: “paciente deve realizar exercício X **duas vezes por semana**”; “seguir **plano alimentar** / receita”; “iniciar **mobilização** conforme protocolo”.
- Futuro: “**marcar retorno** em …”; “**iniciar** atividade Y na próxima sessão”; “**solicitar** que o paciente **relate** acontecimentos / sintomas”; “**encaminhar** para …”; “**solicitar exame** …”; “**registrar** em prontuário / planilha”; “**enviar** mensagem / feedback à equipe”.

### Gatilhos explícitos na fala (PT) — espelhar no JSON

Quando o profissional **nomeia** estas intenções no áudio, a LLM **deve** preencher os arrays (não deixar só na conduta/narrativa):

**→ `professionalActions`:** «ponto(s) de ação», «eu preciso», «preciso marcar/solicitar/agendar», «vou solicitar», «lembrar de», «não esquecer», «minha tarefa», «retorno em», «encaminhar», «pedir exame», «registrar em planilha».

**→ `patientHandout`:** «orientação(ões) ao paciente», «orientar o paciente», «cuidados em casa», «sinais de alerta», «procure o pronto-socorro se», «avise o paciente», «exercícios domiciliares», «instruções ao paciente».

O exemplo JSON do prompt usa `false`/`[]` só como **placeholders**; se houver gatilho, `has*=true` e arrays preenchidos.

**Parser (`parseAndSanitizeEvolutionArtifacts`):** não pode falhar o objeto inteiro por um campo Zod inválido. Aceitar aliases (`patientHandout` aninhado, `orientacoes`, `pontosDeAcao`, actions como string). Um item inválido descarta-se; os demais permanecem.

Cada item deve ser **uma ação verificável ou rastreável** (não um resumo genérico da consulta).

## Fontes de evidência (ordem de garimpo)

1. **Áudio** — transcrição / interpretação: condutas faladas, compromissos, orientações ao paciente que implicam **dever de seguimento pelo profissional**.
2. **Arquivos** (PDF, imagem de laudo) — quando recomendam **próximo passo clínico-administrativo** (pedir exame, correlacionar, reavaliar, repassar ao paciente).
3. **Texto da evolução** — campos `conduta`, `technicalTranscription`, `transcricao_corrigida` e secções de análise de exames: extrair ações **escritas** na conduta (mesmo embutidas em frase), nunca deduzidas.

Extração estrita ([`clinical-strict-extraction-harness`](../clinical-strict-extraction-harness/SKILL.md)):

- Arquivos só geram ação quando o laudo indica o próximo passo **explicitamente**.
- Em `medicationsAndSupplements`, `effects` e `interactions` só entram se ditos ou escritos, nunca por conhecimento farmacológico externo.
- Lista vazia é resposta válida.

Se a mesma ação aparece em mais de uma fonte, **deduplicar** num único `professionalAction` com `label` claro.

NAO INCLUIR em `professionalActions`:

- Texto pensado **para o paciente ler** (cuidados domiciliares, sinais de alerta, adesão em linguagem leiga) → usar `patientHandoutBullets` / `patientHandoutSummary`.
- **Relato só de história** ou achados passados **sem** próximo passo para o profissional.
- **Diagnóstico ou impressão clínica** isolados sem ação associada.
- Inventar tarefas **sem base** no material fornecido (LGPD / segurança clínica).
- **Cadastrar/registrar plano ou pacote comercial** no financeiro → usar `commercialCarePlan` (venda/sessões). Não criar action item «lembrar de cadastrar o plano».

## Plano comercial (`commercialCarePlan`)

Quando o áudio/texto **afirma** que o paciente contratou um plano/pacote de N sessões (ou que a consulta atual é sessão de um plano), ou cita serviço + pagamento:

1. Preencher `commercialCarePlan` no JSON da LLM (ver `EVOLUTION_ARTEFACTOS_PROMPT_BLOCK` em `ai.ts`), incluindo quando houver base:
   - `paymentReceived` (pago / não pago)
   - `paymentMethod` (`CASH|PIX|CARD|TRANSFER|OTHER`)
   - `amountReais` (valor citado, sem inventar)
   - `sessionsAlreadyDone` (quantas sessões já ocorreram — só número; **não** inventar datas)
2. `buildEnrichedFinancialServiceSuggestion` cruza com o catálogo → prefill PACKAGE/SINGLE, sessões, preço e forma de pagamento na Nova Evolução.
3. Confirmação humana → `createPatientPurchase` (Serviços/Fiscal + entrada no Consultório Financeiro se `registerIncomePayment`).
4. Sem match no catálogo → lembrete dismissível em Serviços/Fiscal (`evolution-commercial-plan.ts` localStorage).
5. Com compra criada → Agenda auto-seleciona `TREATMENT_PLAN` se houver sessões `PENDING`.
6. Dinheiro/Pix/valor **nunca** na narrativa clínica (`technicalTranscription` / conduta) — só em `commercialCarePlan`.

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

### Continuar da última (obrigatório)

O botão **«Continuar da última»** (`?patientId=…&copyLast=1`) e o painel **Usar como base** devem transportar **todo** o rascunho da última evolução para a página de edição — não só o texto:

| Campo | Origem | Destino na Nova Evolução |
|-------|--------|--------------------------|
| `content` (corpo) | `Evolution.content` sem blocos anexados | `transcription` / texto editável |
| `examsAnalysis` | Secção `EXAMES COMPLEMENTARES` no `content` | `examsText` |
| `queixa` | `clinicalMeta.formQueixa` (legado: `queixa`) | `patientData.queixa` |
| `diagnostico` | `clinicalMeta.formDiagnostico` (legado: `diagnostico`) | `patientData.diagnostico` |
| `conduta` | `clinicalMeta.formConduta` (legado: `conduta`) | `patientData.conduta` |
| `professionalActions` | JSON da evolução | `reviewProfessionalActions` + `evolutionExtrasRef` |
| `patientHandout` | JSON da evolução | `reviewPatientHandout` + `evolutionExtrasRef` |
| `medicationsAndSupplements` | JSON da evolução | `reviewMedicationsAndSupplements` + `evolutionExtrasRef` |
| `clinicalMeta` | JSON da evolução | `evolutionExtrasRef.clinicalMeta` |

**Persistência dos campos de formulário:** no `saveEvolution`, `mergeFormFieldsIntoClinicalMeta` grava `formQueixa` / `formConduta` / `formDiagnostico` **sem** sobrescrever tags do Clinical Tagger (`diagnostico`, `regiao`, …). Sem essa gravação, «Continuar da última» não consegue restaurar queixa/conduta.

**Aplicação no cliente (`onApply`):** além de `setTranscription` e artefactos, **obrigatório** `setPatientData({ queixa, conduta, diagnostico })` e `setExamsText(examsAnalysis)`. Só preencher `evolutionExtrasRef` deixa Queixa/Conduta/Pontos de Ação vazios na UI.

**Coerção de Orientações (`coercePatientHandoutForReview`):** ao montar o draft, o handout passa por coerção. Se o Zod estrito falhar (`v` ausente/`"1"`, bullet `null`/vazio), a função **deve sanitizar e remontar** — nunca zerar o handout. Bug clássico: Pontos de Ação apareciam (fallback de `items`) e Orientações vinham vazias. Mesma regra de tolerância para medicamentos (`coerceMedicationsAndSupplementsForReview`: descartar só itens inválidos, não a lista inteira).

**Preferências de entrega no `generatePDF`:** carregar `autoDownloadNewEvolution` / `emailNewEvolution` em select **separado** do perfil profissional. Se o select de prefs falhar (Prisma Client desatualizado), **fail-closed** (não baixar / não e-mail) — nunca reativar vias que o user desligou.

**Anti-flash (UX):** com `?copyLast=1` a página **não** pode mostrar primeiro a tela de gravação («Nova Evolução» + mic). Causas típicas: `step` inicia em `recording` e só depois `setStep('form')`; `copyLastFromUrlRef` só preenchido no `useEffect`. Correção obrigatória:
1. Detectar `copyLast`/`patientId` de forma síncrona e iniciar `step='form'`.
2. Estado `copyLastHydrating` até `onApply`/`onSettled` do `CopyLastEvolutionPanel`.
3. Enquanto hidrata: mostrar loading («A carregar a última evolução…»), **ocultar** mic/título «Nova Evolução» e formulário vazio.

**Evoluções antigas sem `formQueixa`/`formConduta`:** `extractLegacyFormFieldsFromContent` recupera secções rotuladas ou a frase de conduta no corpo (ex.: «A conduta atual visa…»). Persistência nova continua a ser a fonte de verdade.

**Ficheiros:** [`evolution-copy-draft.ts`](../../../src/lib/evolution-copy-draft.ts) (`evolutionRowToCopyDraft`, `splitEvolutionContentSections`, `mergeFormFieldsIntoClinicalMeta`, `extractLegacyFormFieldsFromContent`, `describeEvolutionCopyDraft`), [`evolution-copy.ts`](../../../src/server/services/evolution-copy.ts), [`getLastEvolutionCopyDraft`](../../../src/app/actions/patient.ts), [`CopyLastEvolutionPanel`](../../../src/components/dashboard/CopyLastEvolutionPanel.tsx), aplicação em [`new-evolution/page.tsx`](../../../src/app/dashboard/new-evolution/page.tsx).

**PDF:** Orientações e Pontos de Ação **não** entram no documento PDF — vivem na página de edição e na ficha do paciente (`PatientEvolutionArtifacts`). **Medicamentos & Suplementos** entram no PDF como secção destacada (como Exames Complementares), via `formatMedicationsAndSupplementsForDocument` em `generate.ts` / `evolution-pdf.ts`, e também são anexados a `Evolution.content` no save.

### Medicamentos & Suplementos

Garimpar nomes, dose, frequência, via, efeitos, interações e notas a partir de áudio, anexos e texto. Contrato LLM:

- `hasMedicationsAndSupplements`, `medicationsAndSupplements[]`, `medicationsAndSupplementsSummary`
- Persistência: `Evolution.medicationsAndSupplements` (JSON `v: 1`)
- UI: secção no `EvolutionArtifactsReviewEditor` + card na ficha (`PatientEvolutionArtifacts`)
- **Não** confundir com `patientHandout` (adesão genérica sem nome) nem `professionalActions` (tarefa “prescrever X” sem o fármaco já citado)

Ao alterar o shape do draft ou a aplicação no cliente, atualizar este bloco e os testes em `evolution-copy-draft.test.ts`.

**Continuar paciente já cadastrado:** `buildClinicalContinuationExistingContent` inclui Pontos de Ação, Orientações e Medicamentos no contexto da IA. A resposta é mesclada com `mergeClinicalContinuationArtifacts`: item igual é atualizado (dose, prazo), item novo entra, item anterior omitido pela IA permanece.

## Checklist ao alterar esta feature

1. **Limites Zod** em [`src/lib/evolution-artifacts.ts`](../../../src/lib/evolution-artifacts.ts):
   - `professionalActionsStoredSchema`: `items: z.array(...).max(20)` — teto absoluto de itens por evolução.
   - `professionalActionItemSchema`: `type` até **80** chars, `rationale` até **2000**, `dueHint` até **200**, `priority` opcional.
   - `patientHandoutStoredSchema`: até **30** bullets de até **2000** chars (não confundir com action items).
   - `medicationsAndSupplementsStoredSchema`: até **30** itens; `name` até **300**, `effects`/`interactions`/`notes` até **2000**.
   Mudou o teto no prompt? Mudar aqui também.
2. **Tipos válidos** do campo `type` (atualmente `schedule_exam | message | spreadsheet | referral | nutrition_plan | custom`) — se adicionar/remover, conferir UI (ícones/labels) e qualquer agrupamento por tipo em relatórios futuros.
3. **UI de revisão** — `reviewProfessionalActions` / `reviewMedicationsAndSupplements` em [`src/app/dashboard/new-evolution/page.tsx`](../../../src/app/dashboard/new-evolution/page.tsx) controlam a edição manual antes de salvar. Mexer no shape do item exige ajustar essa tela e a chave `EVOLUTION_ARTIFACTS_VERSION`.
4. **Versão dos artefactos** — `EVOLUTION_ARTIFACTS_VERSION` é a chave `v` no JSON persistido (`Evolution.professionalActions`, `Evolution.patientHandout`, `Evolution.medicationsAndSupplements`); bumping requer migração ou `parseAndSanitizeEvolutionArtifacts` retro-compatível.
5. **Sanitização de saída** — `sanitizeActionItem` / `sanitizeMedicationItem` cortam espaços, removem campos vazios e aplicam truncamento; novas chaves no item devem passar por sanitização equivalente.
6. **Cross-skills** — separação `professionalActions` vs `patientHandout` vs `medicationsAndSupplements` é citada também em [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md) ("o que NÃO entra"). Mudar a fronteira exige sincronizar lá.
