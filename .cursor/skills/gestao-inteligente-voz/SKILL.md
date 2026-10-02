---
name: gestao-inteligente-voz
description: >-
  Comandos de voz da Gestão Inteligente (yield / marketplace de ociosidade):
  ativar/desativar, percentual e horas de desconto, ofertar/retirar horários
  (pontual ou série com repetições), janelas semanal/pontual. Usar ao editar
  intake de yield, prompts de áudio do marketplace, YieldIntakePanel,
  /api/yield/intake, ou paridade botões↔voz na aba Gestão Inteligente.
  Gatilhos: yield por áudio, gestão inteligente voz, ofertar com desconto por
  comando, joga pro marketplace, retira oferta, desconto 30%, próximas N terças.
  Espelha o padrão da AgendaIntake (gravar → parar → processar), sem foto/OCR.
---

# Gestão Inteligente por voz (yield)

> **Paridade botões ↔ áudio (não negociável):** tudo que o profissional faz na UI
> de `/dashboard/gestao-inteligente` (ativar, regra %, ofertar horário, retirar,
> janelas) deve ser expressável por comando de voz no mesmo painel.
>
> **Opt-in:** áudio **nunca** preenche a grade sozinha. Só cria/atualiza ofertas
> quando o comando pedir explicitamente (igual ao botão «Ofertar com desconto»).

## Objetivo

Permitir configurar o marketplace de ociosidade em pt-BR por voz, no mesmo
estilo da agenda (`AgendaIntakePanel` + `AgendaAudioRecorder`):

1. Grava → para → `POST /api/yield/intake` (`mode=audio`)
2. LLM extrai JSON rigoroso (`yield-voice-schema`)
3. Servidor aplica via as **mesmas** Server Actions da UI
   (`saveYieldConfig`, `offerAgendaSlotForYield`, `withdrawMarketplaceSlot`,
   `saveYieldOfferWindow`, `deleteYieldOfferWindow`)

## Arquivos canónicos

| Peça | Caminho |
|------|---------|
| Skill (este doc) | `.cursor/skills/gestao-inteligente-voz/SKILL.md` |
| Schema Zod | `src/lib/marketplace/yield-voice-schema.ts` |
| Extract LLM | `src/lib/marketplace/yield-voice-extract.ts` |
| Apply | `src/lib/marketplace/yield-voice-apply.ts` |
| Intake serviço | `src/server/services/yield-intake.ts` |
| API | `src/app/api/yield/intake/route.ts` |
| UI | `src/components/b2b/YieldIntakePanel.tsx` |
| Página | `src/app/(b2b)/dashboard/gestao-inteligente/` |

## Ações do JSON (`action`)

| action | Campos típicos | Efeito |
|--------|----------------|--------|
| `enable` / `disable` | — | Liga/desliga `yieldManagementEnabled` |
| `set_rule` | `discountPercentage`, `hoursBeforeTrigger` | Salva regra global (mesmos inputs da UI) |
| `offer` | `dateExpression`, `timeExpression`, `discountYield?`, `repetitions?`, `weekdays?` | Cria slot(s) `manualOffer` + desconto |
| `withdraw` | `dateExpression`, `timeExpression` | Remove oferta AVAILABLE opt-in |
| `save_window` | `weekdays`, `startTime`/`endTime` ou minutos, `recurrence` WEEKLY\|ONCE, `specificDate?`, `label?` | Preferência de faixa (não gera slots sozinha) |
| `delete_window` | `label?` ou descrição | Soft-delete janela |
| `none` / `ambiguous` | — | Sem trabalho / pedir clarificação |

## Exemplos de áudio

- «Ativa a gestão inteligente com 30% faltando 24 horas.»
- «Oferece amanhã às 15h com 30% de desconto.»
- «Joga as próximas 4 terças às 10h pro marketplace com 25%.»
- «Retira a oferta de quinta às 16h.»
- «Cria janela semanal de segunda a sexta das 14h às 18h.»
- «Desativa a gestão inteligente.»

## Regras de engenharia

1. **Gate de plano:** `canUseYieldManagement` (Premium / Consultório / Clínica) — igual à página.
2. **Rate limit:** `enforceAiBillingRateLimit` + path em `edge-ratelimit` (`/api/yield/intake`).
3. **Zod** no body FormData; áudio com MIME allowlist da evolução/agenda.
4. **Timezone:** `America/Sao_Paulo`; datas via `resolveAppointmentWindow` / `resolveTimeOnDay`.
5. **Série:** `repetitions` (2–16) + weekday → N ofertas; teto alinhado à agenda (16).
6. **Não** reutilizar `extractSchedulingIntent` da agenda para yield puro — schema e prompt próprios. A agenda ainda pode ter `discountYield` em cancel misto; o painel de yield é o canal dedicado de configuração.
7. Após apply, a UI chama `getYieldDashboard()` para refrescar lista/regra.
8. Clinical Calm / tokens: reutilizar `AgendaAudioRecorder`; sem verde success no CTA principal (usar `clinical` quando houver botão de destaque).

## O que NÃO fazer

- Não auto-gerar `ScheduleSlot` AVAILABLE sem `manualOffer` a partir de voz de «ativar».
- Não aceitar foto/OCR no intake de yield.
- Não expor `SUPABASE_SERVICE_ROLE` no cliente.
- Não inventar percentual fora de 1–90 nem horas fora de 1–168.
