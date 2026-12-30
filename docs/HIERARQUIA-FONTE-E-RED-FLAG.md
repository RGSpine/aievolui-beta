# Hierarquia de fonte, comparativo de relato e Red Flag Detector

Documento de referência do que está implementado em `src/lib/clinical-chat/`.
Se o código divergir daqui, **o código vence**.

## 1. A ordem de autoridade (definida pelo produto)

| # | Fonte | Peso | Onde |
|---|-------|------|------|
| 1 | Consulta gravada / evolução / prontuário | 1.00 | T4 / T1 / T2 |
| 2 | Diretrizes, revisões sistemáticas, meta-análises | 0.95 / 0.88 / 0.90 | T8 |
| 3 | Laudos de exames | 0.80 (com conclusão) / 0.65 (só imagem) | T3 |
| 4 | Relatos do paciente | 0.50 | T5 |

Implementação: `source-weights.ts` (`SOURCE_WEIGHTS`, `tierSourceWeight`,
`TIER_AUTHORITY_ORDER` em `context-hierarchy.ts`).

### Por que guideline fica ACIMA do laudo

O laudo descreve **um** exame. A diretriz sintetiza a melhor evidência para
**toda** a condição. Nenhum dos dois sobrescreve o que o profissional viu e
decidiu na consulta — mas, quando laudo e diretriz divergem, o produto **não
escolhe sozinho**: emite divergência (`resolveSourceConflict`,
tolerância 0.15).

### Por que o relato não é descartado por ser o mais fraco

Peso baixo ≠ irrelevância. O relato é a fonte mais **nova** — pode trazer algo
que não existia na consulta. Ele nunca é ignorado: ele **dispara a comparação**.

## 2. Consulta modulada pela diarização

`consultationWeight(speakerMap.confidence)`:

- `high` / `medium` / ausente (consulta antiga) → **1.00**
- `low` → **0.85** (pode haver trecho do acompanhante atribuído ao profissional)

Consulta antiga sem `speakerMap` **não é punida**: assume-se peso cheio, porque
o metadado não existia quando ela foi gravada.

## 3. Comparativo relato × top tier (`report-comparison.ts`)

Decisão **determinística**, zero LLM. Níveis, em ordem de precedência:

| Nível | Gatilho | Efeito na resposta |
|-------|---------|--------------------|
| `urgent` | sinal de alarme detectado | urgência, sem comparar |
| `advise_priority` | interrupção de plano (`parei`, `suspendi`) | retomar plano + falar com profissional |
| `advise_contact` | piora (`piorou`, `aumentou`, `pior`) | comparar com esperado e orientar contato |
| `reassure` | melhora/estabilidade/negação de sintoma | tranquilizar citando a data do prontuário |
| `neutral` | sem base para comparar | não tranquiliza nem alerta |

Detalhes que evitam erro clínico:

- **Piora tem precedência sobre melhora** ("melhorou um pouco mas piorou à noite").
- **Negação é avaliada por oração**: "a dor não parou" ≠ "parou".
- **"parou" isolado saiu** da lista de melhora — era o falso positivo mais comum.
- **Sem top tier**, o nível é `neutral`: nunca tranquilizar sem base.

## 4. Red Flag Detector (`red-flag-detector.ts`)

Determinístico, com lista curada e auditável (`RED_FLAG_RULES`).

### Severidades

| Severidade | Trava exercício | Urgência | Encaixe prioritário |
|-----------|-----------------|----------|---------------------|
| `CRITICAL` | Sim | Sim (SAMU/UPA) | — |
| `HIGH` | Sim | Não | Sim |
| `MEDIUM` | Não | Não | Não (educação em saúde) |

Saída validada por Zod (`clinicalRiskAssessmentSchema`) com a forma do
documento de arquitetura: `severity`, `divergenceSummary`, `triggerId`,
`lockPatientExerciseAdvice`, `escalateToEmergency`, `triggerPrioritySlot`.

### Proteções contra falso positivo/negativo

- **Negação com escopo**: só vale se aparece **antes** do padrão na oração.
- **Citação de terceiro** ("minha mãe teve dor no peito") → ignorado, exceto
  autoagressão.
- **Crônico vs agudo**: sinais CRITICAL/HIGH sem marcador de agudez descem para
  HIGH; `cauda_equina`, `self_harm_risk`, `dvt_signs` e `post_op_infection` são
  **exceções** (emergência pela presença).
- **"sempre" saiu** da lista de crônico: "sempre que ando sinto dor no peito"
  é queixa aguda.

### Escopo declarado

Adulto, dor musculoesquelética e pós-operatório. Sinais fora da lista **não são
detectados** — decisão intencional: um detector conservador e revisável vale
mais que um "esperto" que ninguém audita.

## 5. Ligação (`assess-patient-report.ts`)

Ponto único usado pelas rotas. Garante a precedência:
**trava clínica > comparativo vs evidência > comparativo vs top tier**.

Sem essa ligação, uma rota poderia chamar só o comparativo e tranquilizar um
paciente com sinal de alarme.

## 6. Evidência de alto valor (`evidence-pubmed.ts`)

Filtro normativo ligado por padrão:

```
(practice guideline[pt] OR systematic review[pt] OR meta-analysis[pt] OR guideline[pt])
```

Desligar só para calibração: `CLINICAL_CHAT_EVIDENCE_QUALITY_FILTER=false`.

Citações são reordenadas por força (`sortCitationsByEvidenceStrength`): o
guideline vira sempre `[1]`.

Skill de uso: `.cursor/skills/best-evidence-retrieval/SKILL.md`.

## 7. Orçamento de contexto (`tier-budget.ts`)

- `CONTEXT_TIER_RANK` = ordem de **corte** (quem fica quando aperta).
- `TIER_AUTHORITY_ORDER` = ordem de **autoridade** (quem vence no conflito).
- Não confundir os dois: consulta tem rank 4 mas autoridade 1.
- `CONTEXT_TIER_FLOOR` (T1–T4): degradam, não somem.

## 8. Integração real (o motor plugado no fluxo)

### Baseline (`clinical-baseline.ts`)

Monta o "esperado" a partir do que existe no perfil, em ordem de autoridade:

1. `ClinicalSummary` de consulta gravada / evolução (janela de 120 dias);
2. `ClinicalSummary` de laudo (fallback quando não há consulta);
3. `HealthTask` pendente (plano combinado).

**Relato do paciente não entra** — comparar relato com relato não detecta
novidade, que é exatamente o objetivo.

`expectsImprovement` só é `true` com marcador explícito de recuperação
("evolução favorável", "boa evolução", "deve melhorar"). Sem isso, dor crônica
estável geraria divergência HIGH toda semana.

### Relato gravado (`POST /api/b2c/health-journal`)

```
1. cria o HealthJournalEntry (sempre — o relato é do paciente)
2. assessJournalEntry  → triagem
3. persiste triage (JSONB, versão 1)
4. shouldAlertProfessional → dispatchJournalAlert
5. devolve `triage` na resposta só quando deve interromper o paciente
```

Falha em qualquer passo 2–4 **não desfaz o relato**: vira `triage = NULL`.

### Chat do paciente (`runPatientHealthChat`)

`buildReportSafetyBlock` roda a trava sobre a mensagem ANTES do modelo. O bloco
entra no prompt e a urgência nunca fica abaixo da detectada — o red flag é
determinístico, o gerenciador é LLM, e a trava vence.

### Alerta ao profissional (`journal-alert.ts`)

- Só HIGH/CRITICAL, só para vínculo `ACTIVE`.
- Reaproveita `SharedHealthUpdate` (idempotente por `kind + sourceId`).
- Corpo curto: severidade, sinal, data da baseline. **Não** vai a transcrição.
- Menor de idade sem consentimento do responsável → nada sai (LGPD art. 14).
- Grava `triageSeverity` para a fila de risco (ver abaixo).

### Fila de risco na caixa do profissional

Problema resolvido: o alerta entrava em `SharedHealthUpdate` como um
compartilhamento comum, com a mesma prioridade `high` de um item `INBOX`
qualquer. A piora disputava atenção com rotina — e perdia.

**Coluna `SharedHealthUpdate.triage_severity`** (migration
`20261124220000_shared_update_triage_severity`), `NULL` = compartilhamento
comum. Guardada em coluna, não no título, para ordenar de forma determinística.

**Kind próprio `clinical_alert`** em `DashboardNotificationItem`, com
`clinicalSeverity` exposto — a UI destaca sem inferir por string.

**Ordenação** (`compareByClinicalRisk`): `CRITICAL` → `HIGH` → resto, e só
depois a data. Um CRITICAL de 6 dias atrás fica **acima** de um comum de hoje.

**Texto acionável**: "Urgente — Maria (mãe, 72 anos)" / "Revisar hoje — João",
não "Informação nova — Maria". O corpo mostra o sinal detectado, pulando as
linhas de metadado (`Paciente:`, `Data do relato:`, `Severidade:`).

**Deep-link** direto no relato (`?tab=mapa&journal=<id>`), não na ficha.

**Visual**: ícone `ShieldAlert`, borda e fundo `destructive` para CRITICAL e
`warning` para HIGH — precedência visual sobre qualquer `priority`.

### Push no celular do profissional

A caixa do dashboard só funciona se o profissional abrir o dashboard. Para um
sinal `CRITICAL` isso é tarde demais, então o alerta também vai por **Web Push**
(`sendPushIfNotDelivered`).

- Disparado dentro de `dispatchJournalAlert`, **depois** de o
  `SharedHealthUpdate` existir. `shareHealthUpdateWithLinks` passou a devolver
  `recipients` (só os vínculos que receberam **agora**); quem já tinha a
  atualização não recebe push de novo.
- `dedupeKey = clinical-alert:<entryId>:<professionalProfileId>` — um retry não
  duplica o push, mas um relato novo dispara um novo.
- `kind: "clinical_alert"`, `tag: clinical-alert-<entryId>`.
- **Deep-link** para a ficha já no relato (`alertPushUrl`), igual à caixa.
- Corpo = mesmo `buildAlertBody` (sem transcrição, com dados mínimos).
- **Falha de push é sempre best-effort**: `catch` + `logger.warn`, o alerta já
  está na fila. Sem push configurado (VAPID ausente), `sendPushIfNotDelivered`
  retorna `false` e nada quebra.
- No service worker (`public/sw.js`), `tag` iniciando com `clinical-alert`
  marca a notificação com `requireInteraction` e vibração própria: alerta
  clínico não pode desaparecer como um toast em 3s.
- Retorno passa a expor `pushed` (pushes efetivamente entregues).

### Banner de urgência no Mapa de Saúde (paciente)

A triagem não pode virar só um `toast.success("relato guardado")`. `POST
/api/b2c/health-journal` já devolvia `triage` (só quando
`shouldNotifyPatient`), e o `HealthJournalPanel` descartava a resposta.

- `buildJournalUrgentBanner` (`src/lib/b2c/journal-urgent-banner.ts`) — função
  pura, zero regra clínica. Recebe `{ severity, escalateToEmergency,
  offerPrioritySlot, blockExerciseAdvice }` e decide **como dizer**.
- `escalateToEmergency` **ou** `CRITICAL` → tom `emergency`, com 192/ pronto
  atendimento. HIGH sem escalonamento → `attention`, sem inflar.
- A ação muda com `offerPrioritySlot`: antecipar retorno (agenda) vs. conversar
  com a Esther (`/mapa-saude/perguntas`).
- O banner **nunca dá diagnóstico nem prescreve** — só encaminha e lembra que é
  automático.
- Persiste na tela até o paciente tocar "Entendi": um aviso que some no próximo
  clique não protege ninguém.
- `role="alert"` + `aria-live="assertive"` — leitor de tela interrompe.
- `blockExerciseAdvice` aparece como restrição ("não faça esforço"), nunca como
  liberação.

### Coluna `HealthJournalEntry.triage`

Migration `20261124000000_journal_entry_triage`. Por que persistir:

1. a avaliação depende do prontuário **daquele momento**;
2. alerta ao profissional exige trilha auditável (LGPD art. 37);
3. o chat usa a triagem sem recalcular.

`triage IS NULL` = sem triagem, nunca "sem risco".

## 9. Testes

```
npx tsx --test src/lib/clinical-chat/*.test.ts
npx tsx --test src/lib/b2c/*.test.ts
```

96 + 89 + 9 casos. Cobre: pesos, conflito, orçamento, comparativo, red flag,
ligação (`assess-patient-report`), triagem persistida, alerta ao profissional,
fila de risco (severidade, ordenação, textos) e o banner de urgência do
paciente. A última execução completa de `clinical-chat` + `b2c` somou **210
casos, 0 falhas**.

## 10. Relato escrito tem a mesma trilha

`addHealthJournalEntry` (Server Action de texto) **também** avalia a triagem,
persiste `triage` e dispara red flag + alerta ao profissional. Antes disso,
"dor no peito" digitado não acionava nada — um buraco clínico silencioso, já
que o relato escrito não é menos clínico que o falado.

- A triagem roda **depois** do `create` e relê o registro do banco
  (`assessJournalEntry` busca por `id`), então a coluna `domains` estruturada
  entra na avaliação — o marcador textual não vira sintoma.
- Mesma regra de consentimento da rota de áudio (titular dispensa; menor exige
  responsável) — sem o bypass `guardianConsentGiven: true`.
- A action devolve `triage` no resultado, e o painel mostra o mesmo banner.
- Falha de triagem nunca desfaz o relato: `console`/`logger.warn` +
  `triage NULL`.

Lacunas restantes do plano: **filtro "só alertas"** na central de notificações
(índice parcial `SharedHealthUpdate_professional_user_triage_idx` já existe).

Para o push funcionar em produção, `VAPID_PUBLIC_KEY`/`NEXT_PUBLIC_VAPID_PUBLIC_KEY`
e `VAPID_PRIVATE_KEY` precisam estar definidas (secrets de servidor, nunca
`NEXT_PUBLIC_` na privada) e o profissional precisa ter ativado o push no app.
