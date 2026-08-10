---
name: agenda-profissional-brasil-google
description: >-
  Agenda própria do profissional (timezone Brasil, feriados nacionais), resolução
  temporal em pt-BR, anti-conflito no servidor, áudio para marcações, relatórios
  curtos e cruzamento com evoluções; fase posterior sync opcional Google Calendar
  sobre OAuth já existente. Usar ao modelar Prisma/Appointment, prompts de IA para
  agendamento por voz, UI de calendário, feriados BR, rate limit, ou integração
  Calendar API. Gatilhos: agenda profissional, agendar por áudio, marcar remarcar
  desmarcar por voz, cancelar consulta por voz, conflito de horário,
  amanhã próxima semana feriado nacional, quantos pacientes amanhã, Google Calendar sync.
---

# Agenda profissional (Brasil) + Google (fase 2)

> 🛣️ **Feature em roadmap — ainda não implementada.**
>
> Esta skill é **prescritiva** (guia arquitetural), não descreve código existente. Os caminhos listados em "Estrutura-alvo (a criar)" abaixo **não existem** no repositório hoje; serão criados conforme a feature avançar pelas Fases A–F.
>
> **Stack de auth — leitura obrigatória antes da Fase F:** o app é **híbrido** — a **sessão da aplicação** (proteção de rotas via `proxy.ts` / `middleware.ts`) é **Supabase Auth** (`supabase.auth.getUser()`); o **NextAuth v5** em `src/auth.ts` **continua existindo apenas** para guardar tokens OAuth do Google (`session.accessToken`, escopo `calendar.events`). Login/cadastro parcial com Google usa **Supabase** (openid, email, profile). A identidade canônica do profissional vem do Supabase; o NextAuth fornece **apenas** os tokens do Google para a Agenda.

## Objetivo

Orientar implementação de uma **agenda própria** como fonte de verdade — calendário civil **brasileiro** (timezone padrão `America/Sao_Paulo` ou configurável por profissional), **feriados nacionais** visíveis nas vistas e na lógica de disponibilidade — e, depois, **sincronização opcional** com Google Calendar **reutilizando o OAuth Google já presente** no `src/auth.ts` (NextAuth Google Provider) — bastando estender os escopos. Ver bloco "Stack de auth" acima para a divisão exata entre sessão (Supabase) e tokens externos (NextAuth).

Complementar: **marcações por áudio** (intenção → dados estruturados → validação servidor), **relatórios** entregues como **notificações de texto curto**, e **métricas** cruzando agenda com **evoluções** já persistidas.

## Princípios arquiteturais (não negociáveis)

1. **Fonte de verdade**: eventos de consulta vivem no **Prisma** (ou equivalente servidor). A LLM **propõe** `patientId`/`patientHint`, `start`, `end`, `title`; o **servidor** confirma identidade do paciente, timezone e **livre/ocupado** em transação ou query com exclusão mútua.
2. **Anti-conflito**: nunca confiar na LLM para “estar livre”. Resposta de conflito clara ao utilizador (e ao modelo, se retry): *slot indisponível*, com **sugestão opcional** de horários adjacentes gerada por código (não inventada pela modelo).
3. **LGPD / segurança**: rotas e Server Actions autenticadas; `body`/FormData com **Zod**; texto longo sanitizado se aplicável (`sanitizeText`); dados clínicos sem **service role** no cliente — alinhar com a regra global `security-gold-standard` do repositório.
4. **Áudio**: mesmo padrão conceptual da Nova Evolução — áudio na API com rate limit; extração estruturada; **persistência só após validação** de slots e ACL do paciente.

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

## Pipeline áudio → marcação (resumo)

**UX (alinhada à Nova Evolução):** `AgendaAudioRecorder` — botão circular azul para gravar; ao parar (quadrado vermelho) envia automaticamente para a API (sem «Processar áudio»). Durante a gravação: pausar, continuar, interromper/descartar, marcador de tempo (`RecordingDurationMarker`). Foto: `AgendaMediaUploadButton` («Tirar foto / subir arquivo»).

**Vários pacientes no mesmo áudio:** o prompt em `scheduling-ai-extract.ts` inclui exemplo explícito (Caio/Victor/Viviane amanhã 08:30/09:30/10:30) → array `appointments` com um objeto por slot; até **16** itens.

**Mesmo paciente em vários dias:** "Marque para terça e quinta às 19:30 Eric" ou "agende as próximas 8 segundas às 10h" → uma entrada por dia (ou um `dateExpression` composto que o servidor expande via `expandMultiDayDateExpressions`). Remarcar/desmarcar **não** expandem séries.

```
[Cliente] gravação áudio — parar dispara POST automaticamente
    -> POST /api/agenda/intake (Zod, rate limit, MIME/tamanho)

[Servidor] transcrição / extract intent (Gemini ou ASR existente)
    -> JSON: { action, patientRef, dateHints, timeHints, durationMinutes? }

[Servidor] resolve paciente (match na lista OU `resolveOrCreatePatientForBooking` cria ficha mínima)
    -> resolve instantes UTC
    -> query overlap Appointments
    -> create OU erro + suggestedSlots (código)
```

Persistir **áudio bruto** só se política de retenção o permitir; preferir **metadata** + transcript sanitizado.

## Comandos de voz: criar, remarcar, desmarcar (implementado)

O intake reconhece **três operações**. A classificação do verbo **não depende só do prompt**: existe um léxico determinístico e testado que corrige a LLM quando ela devolve `create` para uma frase que pede remarcação/cancelamento.

| Operação | `action` | Termos reconhecidos |
|----------|----------|---------------------|
| Criar | `create` | marcar, marque, marcação, agendar, agende, agendamento, "faça o agendamento", encaixar, encaixe, reservar, reserve, colocar, incluir |
| Remarcar | `reschedule` | remarcar, remarque, reagendar, reagende, transferir, transfira, mudar, mude, trocar, troque, alterar, altere, adiar, adie, antecipar, passar, passe, mover, mova, realocar |
| Desmarcar | `cancel` | desmarcar, desmarque, cancelar, cancele, anular, anule, excluir, apagar, remover, "tirar da agenda", suspender, "não vem", desistiu |

**Armadilha ortográfica (não remover os radicais duplicados):**

- `desmarcar` contém `marcar` e `reagendar` contém `agendar`. A fronteira `\b` à esquerda do radical é o que impede a colisão — sem ela, "desmarque" cai em `create` e apaga a agenda errada.
- Verbos em `-car` mudam no imperativo: `marcar`→`marque`, `trocar`→`troque`, `realocar`→`realoque`. Cada família precisa dos **dois** radicais (`marc` + `marqu`, `troc` + `troqu`).

**Prioridade de classificação** (em `detectSchedulingCommandKind`): cancelar → remarcar → verbo de criar → verbos genéricos com contexto de agenda → substantivo de marcação. Cancelar/remarcar vêm primeiro para que "desmarque a consulta que agendei" não vire criação; os genéricos vêm antes do substantivo para que "exclua a marcação" seja cancelamento.

**Campos por operação:**

- `create` — exige `patientNameGuess` + `dateExpression` + `timeExpression`. Pode criar placeholder `agendaOnly` (nunca ficha clínica). Datas compostas ("terça e quinta", "próximas N segundas") são **expandidas** em `planSchedulingCommands` / `bookAppointmentsFromItems` para N creates com a mesma hora — o paciente resolve-se uma vez por slot (placeholder reutilizado no lote).
- `reschedule` — exige `patientNameGuess` + destino em `newDateExpression` e/ou `newTimeExpression`. `dateExpression`/`timeExpression` descrevem a marcação **atual** e são opcionais. Sem nova data mantém o dia; sem nova hora mantém a hora; a **duração original é preservada**.
- `cancel` — exige só `patientNameGuess`; data/hora apenas refinam qual marcação.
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
| Testes | `npm run test:appointment-libs` |

Ao adicionar sinónimos, **adicionar caso no teste** correspondente — é o que impede regressão de prefixo/ortografia.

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

## Estrutura-alvo (a criar)

> ⚠️ **Os caminhos abaixo ainda não existem no repositório.** Serão criados conforme a feature evoluir pelas Fases A–F. Antes de assumir qualquer caminho, validar com `Glob`/leitura — quando a feature for implementada, esta tabela vira o "mapa do código".

| Área | Caminho (alvo) |
|------|----------------|
| Schema e migrações | `prisma/schema.prisma` — modelo `Appointment` (ou nome alinhado à equipa) + enums `status` |
| Ações servidor / API áudio | `src/app/api/...`, `src/app/actions/...` — Zod + `checkRateLimit` onde aplicável |
| Feriados BR | `src/lib/brazil-national-holidays.ts` (ou pacote + wrapper) |
| Resolução temporal | `src/lib/schedule-temporal-parse.ts` (entrada: texto + `now` + timezone) |
| Conflitos / slots | `src/lib/appointment-availability.ts` |
| Prompts IA agendamento | `src/app/actions/ai.ts` ou módulo dedicado `src/lib/ai-scheduling-prompt.ts` |
| UI calendário | `src/app/dashboard/agenda/page.tsx` |
| Gravação áudio agenda | `src/components/dashboard/AgendaAudioRecorder.tsx` |
| Upload foto agenda | `src/components/dashboard/AgendaMediaUploadButton.tsx` |
| Painéis intake/relatório | `AgendaIntakePanel.tsx`, `AgendaReportsPanel.tsx` |
| Skill | `.cursor/skills/agenda-profissional-brasil-google/SKILL.md` (este ficheiro) |

Ajustar caminhos reais quando a feature for mergeada.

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

### Fase C — Áudio e IA

7. **POST API** (espelhar padrões de `/api/evolution`): auth, rate limit, limites de ficheiro, Zod.
8. **Prompt + schema JSON** para extrair intenção de agendamento; **merge** com output do parser temporal quando o texto for explícito em datas.
9. **Fluxo feliz + conflito**: mensagens UX; opcional **retry** com contexto de erro para a LLM **sem** confiar na verificação de overlap na modelo.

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

*Última orientação: ao editar prompts ou rotas de agendamento, reler este skill e a regra `security-gold-standard` do projeto.*

## Skills relacionadas

- Hub paciente (agenda ↔ financeiro ↔ evolução ↔ chat): [`patient-cross-feature-hub`](../patient-cross-feature-hub/SKILL.md)
- Chat clínico (agenda/financeiro só por termos explícitos): [`clinical-chat-patient-context`](../clinical-chat-patient-context/SKILL.md)
