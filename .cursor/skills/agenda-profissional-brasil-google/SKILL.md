---
name: agenda-profissional-brasil-google
description: >-
  Agenda própria do profissional (timezone Brasil, feriados nacionais), resolução
  temporal em pt-BR, anti-conflito no servidor, marcações só manuais ou por áudio
  (sem foto/OCR no intake), relatórios curtos e cruzamento com evoluções; sync
  opcional Google Calendar sobre OAuth já existente. Usar ao modelar
  Prisma/Appointment, prompts de IA para agendamento por voz, UI de calendário,
  feriados BR, rate limit, ou integração Calendar API. Gatilhos: agenda
  profissional, agendar por áudio, marcar remarcar desmarcar por voz, cancelar
  consulta por voz, conflito de horário, amanhã próxima semana feriado nacional,
  quantos pacientes amanhã, Google Calendar sync. NÃO reintroduzir foto/imagem
  no intake da agenda.
---

# Agenda profissional (Brasil) + Google (fase 2)

> **Canais de marcação (produto — não negociável):** apenas **manual** (UI do calendário / formulário) e **áudio** (comando de voz → intake IA). **Foto, PDF, OCR e upload de imagem foram removidos** do fluxo de agenda. Não recriar `AgendaMediaUploadButton`, `mode=image`, nem `AppointmentSource.OCR` no intake.
>
> O núcleo de agenda (Prisma `Appointment`, Schedule-X, intake por voz, comandos create/reschedule/cancel/rename) **já existe**. Secções de roadmap abaixo cobrem o que ainda é evolutivo (relatórios avançados, Google sync fino, etc.).
>
> **Stack de auth:** sessão da app = **Supabase Auth** (`proxy.ts` / `middleware.ts`); **NextAuth v5** em `src/auth.ts` só para tokens OAuth Google (`calendar.events`). Identidade canónica = Supabase.

## Objetivo

Manter a **agenda própria** como fonte de verdade — calendário civil **brasileiro** (`America/Sao_Paulo`), **feriados nacionais**, anti-conflito no servidor — e **sincronização opcional** com Google Calendar via OAuth já presente.

Complementar: **marcações por áudio** (única via assistida por IA), **relatórios** curtos, e **métricas** cruzando agenda com evoluções.

## Canais de entrada (manual × áudio)

| Canal | Como o profissional marca | `AppointmentSource` | UI |
|-------|---------------------------|---------------------|-----|
| **Manual** | Clique no calendário, formulário, pacotes em lote | `MANUAL` (ou equivalente do fluxo) | Schedule-X + painéis de edição |
| **Áudio** | Grava comando → para → POST automático | `VOICE` | `AgendaIntakePanel` + `AgendaAudioRecorder` |
| ~~Foto / PDF~~ | **Removido** | ~~`OCR`~~ — não usar no intake | — |

### Pacientes clínicos vs placeholder da agenda (não negociável)

| Ação | Cria ficha em **Pacientes**? | O que acontece |
|------|------------------------------|----------------|
| Marcar (manual/voz) com nome novo | **Não** | Cria/reusa `Patient` com `agendaOnly: true` (só agenda) |
| Marcar ligada a paciente clínico já existente | Não cria nova | Reusa o `patientId` clínico |
| Só «Marcar realizada» | **Não** | Muda `status` → `COMPLETED` (+ financeiro se aplicável) |
| **Realizada → Nova evolução → salvar** | **Sim**, se ainda não houver ficha | Promote do placeholder (`agendaOnly: false`) **ou** vínculo a clínico similar (mesmo aviso SIM/NÃO da Nova Evolução) |

**Fluxo canónico:** Agenda (nome) → **Marcar realizada** → **Nova evolução** → aviso de homónimo se houver → salvar → aparece em Pacientes.

- Lista Pacientes: sempre `clinicalPatientWhere` (`agendaOnly: false`).
- Fantasmas legados (clínicos com 0 evoluções **e** pelo menos uma marcação, sem idade/diagnóstico/histórico): `demoteAgendaGhostClinicalPatients` / `scripts/demote-agenda-ghost-clinical-patients.ts`. Cadastro tradicional vazio (sem marcação) **não** é demovido.
- Elegibilidade: `evaluateAppointmentEvolutionEligibility` exige `COMPLETED` antes de evoluir a partir da marcação.

**Porquê só áudio (além do manual):**

1. **Produto** — a agenda por comando é conversacional (marcar/remarcar/desmarcar/renomear em pt-BR). Foto de anotação/exame era OCR paralelo, ambíguo e pouco usado face à voz.
2. **Segurança / LGPD** — menos superfícies multimodais (MIME, tamanho, OCR de documentos clínicos) no caminho de marcação; áudio já passa por rate limit de billing + Zod + ACL.
3. **Contrato simples** — API aceita só `mode=audio` + ficheiro `audio`. Pedidos com `mode=image` ou sem áudio → **400** com mensagem explícita.
4. **Paridade web/mobile** — mesmo contrato; mobile **não** oferece picker de imagem no painel de agenda.

**O que NÃO fazer ao editar esta feature:**

- Não voltar a importar/criar botão «Tirar foto / subir arquivo» na agenda.
- Não aceitar `images` em `extractSchedulingIntent` para agenda.
- Não mapear intake → `AppointmentSource.OCR`.
- Foto/áudio no **Consultório financeiro** ou **Nova Evolução** são features **outras** — não misturar com agenda.

## Princípios arquiteturais (não negociáveis)

1. **Fonte de verdade**: eventos vivem no **Prisma**. A LLM **propõe**; o **servidor** confirma paciente, timezone e **livre/ocupado**.
2. **Anti-conflito**: nunca confiar na LLM para “estar livre”. Sugestões de slots vêm de **código**.
3. **LGPD / segurança**: rotas autenticadas; FormData com **Zod**; sem service role no cliente — regra `security-gold-standard`.
4. **Áudio apenas no intake IA**: padrão da Nova Evolução (gravar → parar envia); rate limit; **persistência só após validação** de slots e ACL. Sem fallback para imagem.

## Calendário brasileiro e feriados nacionais

- **Timezone**: armazenar **UTC no banco** (`timestamptz`) e converter sempre com biblioteca explícita (ex.: Luxon/Temporal) usando IANA `America/Sao_Paulo` por defeito ou `professional.timezone` quando existir.
- **Feriados nacionais**: manter lista **derivada de fonte oficial** (ex.: tabela por ano ou pacote `date-holidays` com país `BR` **só nacional**, sem estaduais na v1 salvo decisão produto). Feriados móveis (Páscoa/Carnaval/Corpus Christi) devem vir de **cálculo ou dataset**, não da LLM.
- **UI**: indicar feriado na grelha; opcionalmente bloquear marcação em feriado **só se** a clínica configurar assim (regra de negócio, não hardcoded obrigatório).

## Resolução temporal (pt-BR)

Resolver **no servidor** com relógio de referência = **agora no timezone do profissional** + data de contexto da sessão se existir:

| Linguagem natural | Comportamento esperado |
|-------------------|------------------------|
| Amanhã / hoje / depois de amanhã | Dia civil local |
| **Essa terça** / **esta quinta** / **nesta sexta** | Weekday **ainda por vir** (`essaWeekdayOccurrence`): domingo + "essa terça" → terça iminente; se hoje já é terça → hoje |
| **Terça** (só o nome, sem "próxima") | Igual a "essa terça" |
| Semana que vem | Segunda da semana seguinte até domingo (semana começa segunda) |
| Próxima segunda / próxima quinta | Ocorrência **estritamente posterior**; se hoje for esse weekday → +7 dias |
| 26/05, 26/05/2026, dia 26, 30 de abril | Data numérica; ano corrente se ainda futuro |
| Quinta dia 30 de abril | Validar weekday vs calendário; ambíguo se não bater |
| “Às 14” | Interpretar como 14:00 local; ambiguidade manhã/tarde → pedir confirmação |
| **Terça e quinta** / **segunda, quarta e sexta** | Mesmo paciente+hora → **N marcações** (uma por weekday). Semântica de cada dia = "essa X" |
| **Próximas 8 segundas** / **as próximas oito terças** | Série semanal: 1.ª = `nextWeekdayOccurrence`, depois +7 dias; teto 16 |

A LLM pode **pre-parse** para JSON; o servidor **re-parse** com biblioteca e rejeita ambiguidades críticas.

## Pipeline áudio → marcação (única via IA)

**UX:** `AgendaIntakePanel` embute só `AgendaAudioRecorder` — botão circular azul para gravar; ao parar (quadrado vermelho) envia automaticamente (sem «Processar áudio»). Durante a gravação: pausar, continuar, interromper/descartar, `RecordingDurationMarker`. Textos de produto: «Agenda por áudio» (toolbar, modal, upsell `voice-agenda`). **Não há** secção de foto.

**Entrada API (contrato fechado):**

| Campo FormData | Obrigatório | Notas |
|----------------|-------------|--------|
| `mode` | sim | Literal `"audio"` apenas (`z.literal("audio")`) |
| `audio` | sim | MIME em `ALLOWED_AUDIO_MIME`, máx. `MAX_AUDIO_BYTES` |

Rotas: `POST /api/agenda/intake` (web) e `processAgendaIntakeForUser` via `POST /api/v1/agenda/intake` (mobile). Ambas rejeitam imagem.

**Extract:** `extractSchedulingIntent({ patients, services, audio })` — exige `audio.base64`; sem parâmetro `images`.

**Source:** sempre `AppointmentSource.VOICE` neste fluxo.

**Vários pacientes no mesmo áudio:** prompt em `scheduling-ai-extract.ts` (Caio/Victor/Viviane…) → array `appointments`; até **16** itens.

**Mesmo paciente em vários dias:** "terça e quinta às 19:30 Eric" / "próximas 8 segundas às 10h" → expansão servidor (`expandMultiDayDateExpressions` / `alignSiblingCreateDates`). Datas explícitas ("18/08", "20/08") têm prioridade. Remarcar/desmarcar/renomear **não** expandem séries.

```
[Cliente] AgendaAudioRecorder — parar → FormData(mode=audio, audio)
    -> POST /api/agenda/intake (Zod mode=audio, rate limit, MIME/tamanho)

[Servidor] extractSchedulingIntent(áudio) → JSON estruturado
    -> planSchedulingCommands + applySchedulingIntent
    -> overlap Appointments → create/reschedule/cancel/rename
    -> source = VOICE
```

Persistir **áudio bruto** só se política de retenção o permitir; preferir **metadata** + transcript sanitizado.

## Comandos de voz: criar, remarcar, desmarcar, renomear (implementado)

O intake reconhece **quatro operações**. A classificação do verbo **não depende só do prompt**: existe um léxico determinístico e testado que corrige a LLM quando ela devolve `create` para uma frase que pede remarcação/cancelamento/renomeação.

| Operação | `action` | Termos reconhecidos |
|----------|----------|---------------------|
| Criar | `create` | marcar, marque, marcação, agendar, agende, agendamento, "faça o agendamento", encaixar, encaixe, reservar, reserve, colocar, incluir |
| Remarcar | `reschedule` | remarcar, remarque, reagendar, reagende, transferir, transfira, "mudar o horário/dia", trocar, troque, alterar, altere, adiar, adie, antecipar, passar, passe, mover, mova, realocar |
| Desmarcar | `cancel` | desmarcar, desmarque, cancelar, cancele, anular, anule, excluir, apagar, remover, "tirar da agenda", suspender, "não vem", desistiu |
| Renomear | `rename` | renomear, renomeie, "corrigir o nome", "mudar o nome", "trocar o nome" (não confundir com remarcar) |

**Armadilha ortográfica (não remover os radicais duplicados):**

- `desmarcar` contém `marcar` e `reagendar` contém `agendar`. A fronteira `\b` à esquerda do radical é o que impede a colisão — sem ela, "desmarque" cai em `create` e apaga a agenda errada.
- Verbos em `-car` mudam no imperativo: `marcar`→`marque`, `trocar`→`troque`, `realocar`→`realoque`. Cada família precisa dos **dois** radicais (`marc` + `marqu`, `troc` + `troqu`).

**Prioridade de classificação** (em `detectSchedulingCommandKind`): cancelar → **renomear** → remarcar → verbo de criar → verbos genéricos com contexto de agenda → substantivo de marcação. Renomear vem antes dos fracos `mud`/`troc` para que "mude o nome do FECHADO" não vire remarcação.

**Campos por operação:**

- `create` — exige `patientNameGuess` + `dateExpression` + `timeExpression`. Pode criar placeholder `agendaOnly` (nunca ficha clínica). Datas compostas ("terça e quinta", "próximas N segundas") são **expandidas** em `planSchedulingCommands` / `bookAppointmentsFromItems` para N creates com a mesma hora — o paciente resolve-se uma vez por slot (placeholder reutilizado no lote). Itens separados do mesmo paciente com weekdays bare são alinhados (`alignSiblingCreateDates`).
- `reschedule` — exige `patientNameGuess` + destino em `newDateExpression` e/ou `newTimeExpression`. `dateExpression`/`timeExpression` descrevem a marcação **atual** e são opcionais. Sem nova data mantém o dia; sem nova hora mantém a hora; a **duração original é preservada**.
- `cancel` — exige só `patientNameGuess`; data/hora apenas refinam qual marcação.
- `rename` — exige `patientNameGuess` (rótulo atual no card, incl. título Google) + `newPatientNameGuess`. Atualiza paciente **e** `title` (GOOGLE_SYNC exibe o título).
- `itemAction` por item permite áudio misto ("desmarque a Ana e agende o Bruno").

**Resolução do alvo** (`selectAppointmentForCommand`): monta o conjunto de candidatas (dia dito, ou só as **futuras** quando não houver dia) → casa a hora dita → cai na única candidata → sem pista nenhuma, usa a **próxima marcação futura**.

A hora desempata **com ou sem dia informado**: "desmarque a Ana das 14h" filtra as futuras dela pela hora local, não pega só a próxima. Hora cheia ("14h") também alcança slots dentro daquela hora (14:30); hora com minutos ("14:15") casa só o minuto exato. Repetida em dias diferentes, ganha a próxima ocorrência.

Quando a hora dita não existe entre as candidatas, ou sobram várias no mesmo dia sem hora, devolve erro **listando os horários reais** em vez de adivinhar — remarcar e desmarcar são destrutivos. Sem dia explícito, marcações passadas ficam fora do alcance mesmo que batam na hora.

**Remarcar/desmarcar nunca criam paciente.** O alvo é resolvido contra quem já tem marcação ativa (incluindo placeholders `agendaOnly`, que não aparecem na lista clínica), via `resolvePatientFromGuess`.

Conflito de horário, push para o Google e efeitos financeiros continuam em `updateAppointmentForUser` / `cancelAppointmentForUser` — o executor só resolve o alvo.

### Mapa do código (existe hoje)

| Papel | Caminho |
|-------|---------|
| Léxico pt-BR + reconciliação | `src/lib/scheduling-command-terms.ts` |
| Agrupamento por operação + expand multi-dia | `src/lib/scheduling-command-plan.ts` (`expandCreateItemsMultiDay`) |
| Resolução temporal (+ multi-dia) | `src/lib/schedule-temporal-parse.ts` (`expandMultiDayDateExpressions`) |
| Resolução do alvo / destino | `src/lib/scheduling-appointment-match.ts` |
| Parser de hora (puro) | `src/lib/schedule-time-expression.ts` |
| Prompt + schema | `src/lib/scheduling-ai-extract.ts`, `src/lib/scheduling-intent-schema.ts` |
| Execução (3 operações) | `src/server/services/agenda-voice-commands.ts` |
| Entradas | `src/app/api/agenda/intake/route.ts` (web), `src/server/services/agenda-intake.ts` (API v1/mobile) |
| UI intake | `AgendaIntakePanel.tsx`, `AgendaAudioRecorder.tsx`, labels em `AgendaToolsToolbar.tsx` |
| Testes | `npm run test:appointment-libs` |

Ao adicionar sinónimos, **adicionar caso no teste** correspondente — é o que impede regressão de prefixo/ortografia.

**Histórico (não reabrir sem decisão de produto):** existiu `mode=image` + `AgendaMediaUploadButton` + OCR → `AppointmentSource.OCR`. Removido de propósito; o enum `OCR` pode permanecer no Prisma por dados legados, mas **nenhum caminho de intake novo** o deve escrever.

## Relatórios curtos e notificações

- Perguntas tipo: *“Quantos pacientes tenho amanhã?”*, *“Quais os nomes?”*, *“Quantos atendi na última semana / último mês?”* → **queries Prisma** agregadas; resposta **curta** para toast/banner/in-app notification (sem dados desnecessários).
- “Atendi” deve ter definição única: ex.: `Appointment.status = COMPLETED` **e** existência de `Evolution` ligada ao mesmo paciente/data — **definir no schema** e não mudar silenciosamente.

## Cruzamento com evoluções e Estatísticas

- Chaves prováveis: `patientId`, `professionalUserId`, intervalo de datas.
- Evitar dupla contagem: uma consulta agendada ≠ sempre uma evolução; métricas separadas **agendados** vs **com evolução registada**.

## Fase 2 — Google Calendar (OAuth)

- **Identidade da sessão** continua via **Supabase Auth** (proxy/middleware) — Calendar não substitui isso. O profissional já está autenticado quando concede o consentimento Google.
- **OAuth Google** vive no NextAuth (`src/auth.ts`); escopo em `authorization.params.scope`: `openid email profile https://www.googleapis.com/auth/calendar.events`.
- **Refresh token**: o Google só devolve `refresh_token` no **primeiro consentimento** com `access_type=offline` + `prompt=consent`. Configurar isso na fase 2 (parâmetros adicionais do Google Provider) e persistir no `Account` do Prisma (já gerido pelo `@auth/prisma-adapter`).
- **Modo recomendado** na primeira integração: **push** de eventos criados/alterados na app para um calendário escolhido; política clara para eventos criados **só** no Google (importação é esforço à parte).
- **Nunca** substituir a validação de conflitos na base interna por leitura só do Google.

## Mapa de ficheiros (intake e calendário)

| Área | Caminho |
|------|---------|
| Schema | `prisma/schema.prisma` — `Appointment`, `AppointmentSource` (`MANUAL` \| `VOICE` \| `GOOGLE_SYNC` \| legado `OCR`) |
| API web intake | `src/app/api/agenda/intake/route.ts` — só `mode=audio` |
| Serviço partilhado | `src/server/services/agenda-intake.ts` |
| API v1 / mobile | `src/app/api/v1/agenda/intake/route.ts` |
| Extract IA | `src/lib/scheduling-ai-extract.ts` — áudio obrigatório |
| UI calendário | `src/app/dashboard/agenda/`, `AgendaScheduleXView.tsx` |
| Gravação | `src/components/dashboard/AgendaAudioRecorder.tsx` |
| Painel intake | `src/components/dashboard/AgendaIntakePanel.tsx` (web), `apps/mobile/components/AgendaIntakePanel.tsx` |
| Toolbar / modal | `src/components/dashboard/agenda/AgendaToolsToolbar.tsx` |
| Upsell | `src/lib/premium-feature-upsell.ts` → `voice-agenda` |
| Relatórios | `AgendaReportsPanel.tsx` (voz/texto — não confundir com intake de marcação) |
| Skill | este ficheiro |

**Removido (não recriar):** `src/components/dashboard/AgendaMediaUploadButton.tsx`.

## Contrato de comportamento para prompts (LLM)

Instruir o modelo a:

- Devolver **apenas** JSON no schema acordado (`action`, `patientNameOrId`, `dateExpression`, `timeExpression`, `durationMinutes`, `notes` opcional).
- **Nunca** afirmar que um horário está livre; usar linguagem: *“proposta sujeita à confirmação do sistema”*.
- Em conflito, **não** sugerir horários alternativos inventados; deixar o **servidor** devolver alternativas.
- Respeitar profissão e contexto clínico: não agendar fora do perfil do produto (ex.: só utilizadores autenticados com relação ao paciente).

## Skills relacionadas

- Pipeline áudio evolução (padrão técnico): [`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md)

---

## Próximos passos (roadmap sugerido)

Ordem sugerida para alinhar às intenções do produto e à análise anterior (agenda própria primeiro, Google depois).

### Fase A — Fundação de dados e regras

1. **Modelar `Appointment` (nome final alinhado à equipa)**: `professionalUserId`, `patientId`, `startAt`, `endAt`, `timezoneAtBooking`, `status`, `source` (`MANUAL` \| `VOICE` \| `GOOGLE_SYNC` futuro), `createdAt`/`updatedAt`; índice composto para queries de overlap `(professionalUserId, startAt, endAt)` ou exclusão por range.
2. **Server Action ou rota interna**: criar/alterar/cancelar com **Zod** + verificação de overlap **sempre** no servidor.
3. **`brazil-national-holidays`**: implementar lista ou dependência certificada por ano; testes unitários para datas fixas e móveis conhecidas.
4. **`schedule-temporal-parse`**: função pura `resolveAppointmentWindow(expression, now, tz) -> Result` com testes para os exemplos do prompt (amanhã, semana que vem, próxima segunda, dia 30 de abril).

### Fase B — UI e fluxo manual

5. **Página calendário** (vista semana prioritária): listar appointments do profissional; badges de feriado; criar/editar manual com picker em timezone local.
6. **Regras opcionais**: duração padrão, buffer entre consultas — configuráveis mais tarde.

### Fase C — Áudio e IA (implementado — só voz)

7. **POST API** intake: auth, rate limit billing, MIME/tamanho de **áudio**, Zod `mode=audio`.
8. **Prompt + schema JSON** + parser temporal no servidor; **sem** ramo de imagem/OCR.
9. **Fluxo feliz + conflito** + rename; UX «Agenda por áudio» em web e mobile.

### Fase D — Relatórios e notificações

10. **Queries** para contagens e listas (amanhã, semana, mês); endpoint ou Server Action dedicada a “insight curto”.
11. **UI**: toasts ou centro de notificações com texto curto; não expor PII em logs.

### Fase E — Estatísticas

12. **Definir métricas** “atendidos” vs “evolução registada”; materializar agregações ou usar jobs se volume crescer.
13. **Integrar** com o módulo de Estatísticas existente (mesmo padrão de auth e filtros por profissional).

### Fase F — Google Calendar (opcional)

14. **Google Provider do NextAuth** em `src/auth.ts`: escopo `openid email profile https://www.googleapis.com/auth/calendar.events`; parâmetros `access_type=offline` e `prompt=consent` para `refresh_token`. **Não tocar** no proxy/middleware — a sessão da app continua sendo Supabase Auth.
15. **Persistência de tokens**: o `@auth/prisma-adapter` já grava `access_token` / `refresh_token` / `expires_at` na tabela `Account` (Prisma). Ler esses campos via Prisma na Server Action que vai conversar com o Google Calendar API; refrescar manualmente quando expirado (NextAuth com `strategy: "jwt"` não refresca tokens externos automaticamente).
16. **Sync push**: job ou Server Action para enviar `Appointment` criados/alterados ao calendário escolhido, **após** commit na base. Nunca confiar no Google como fonte de verdade para conflito (ver "Anti-conflito" nos princípios).
17. **Política de sync** documentada para suporte e LGPD (conta pessoal vs profissional, revogação de consentimento, retenção dos `event_id` do Google).

### Transversal

- **Testes**: overlap edge (tocar no `end` exato de outro slot), DST no `America/Sao_Paulo` (casos raros mas documentados), feriado em dia útil.
- **Observabilidade**: métricas de falha de parse temporal vs conflito vs sucesso.

---

*Última orientação: ao editar prompts ou rotas de agendamento, reler este skill e a regra `security-gold-standard`. Qualquer pedido para «voltar a pôr foto na agenda» exige decisão explícita de produto — o default é **rejeitar** e manter só manual + áudio.*

## Skills relacionadas

- Hub paciente (agenda ↔ financeiro ↔ evolução ↔ chat): [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)
- Chat clínico (agenda/financeiro só por termos explícitos): [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md)
