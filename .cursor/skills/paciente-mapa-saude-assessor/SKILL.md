---
name: paciente-mapa-saude-assessor
description: >-
  Assessor de saúde B2C (Mapa de Saúde): áudio curto de consulta, laudos/exames,
  memória ClinicalSummary + HealthTasks, chat 1:1 com evidência PubMed/Perplexity.
  Usar ao editar src/lib/b2c/*, src/app/api/b2c/health-*, HealthMapClient,
  HealthIntakePanel, HealthChatPanel ou migrations PatientHealthChat*.
  Gatilhos: mapa de saúde, assessor paciente, health-intake, health-chat B2C,
  áudio consulta paciente, exame paciente, memória clínica B2C.
---

# Assessor de saúde do paciente (Mapa de Saúde)

## Objetivo

Pipeline **paciente → memória persistida → assessor contínuo**, espelhando padrões do profissional (áudio curto tipo agenda + evidência tipo Ester), com linguagem e isolamento B2C.

## Pipeline

```
[/mapa-saude] HealthMapClient
  -> HealthIntakePanel
       áudio ≤40 min (janelas) + até 3 anexos (bundle)
       -> POST /api/b2c/health-intake
       -> processHealthIntake (Gemini 2.5 Flash)
       -> ClinicalSummary.structured + HealthTasks
       -> runPatientHealthManager (Flash + DeepSeek V4, panorama)

  -> HealthChatPanel (assistente, papel de compilado como a Ester)
       -> POST /api/b2c/health-chat
       -> runPatientHealthChat
            1. compilado do perfil: panorama, check-in diário (opcional),
               agenda (próximas e feitas), o que foi dito, arquivos/laudos, atividades
            2. runPatientHealthManager → conclusões + match vitrine
            3. Se a pergunta pede opinião/risco OU o gerenciador marca
               urgência soon/urgent: PubMed + Perplexity embasam o raciocínio
            4. Gemini 2.5 Flash redige a opinião em linguagem leiga
            5. Referências na UI só se o paciente pedir fontes
```

## Economia de tokens (orquestrador)

Protocolo canônico: [`docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md`](../../../docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md).

| Risco | Exemplos B2C | Pipeline alvo |
|-------|--------------|---------------|
| R0 | tarefa/retorno/vitrine/FAQ produto | Prisma + texto canônico / cache; **sem** DeepSeek nem evidência |
| R1 | sintomas, laudo, cruzar memória | Flash extract → validate → Flash redação; DeepSeek só se urgência ou match incerto |
| R2 | urgência | Protocolo emergência fixo; sem vitrine |

Fases A+B no código: risco R0/R1/R2 → cache semântico (`semantic-cache`) → R0 Prisma/FAQ → R1 manager enxuto; telemetria `ai_usage` em intake/manager/chat.

## Gerenciador (`health-manager.ts`)

| Etapa | Modelo | Papel |
|-------|--------|-------|
| Análise | `getGeminiFastModel` (gemini-2.5-flash) | Sintomas, especialidades, profileIds da vitrine |
| Refino | DeepSeek V4 (`deepseek-v4-flash`) | **Condicional** (alvo): só urgência≠routine ou match incerto; hoje ainda roda sempre |
| Match | Código | Só `profileId` presentes em `getMarketplaceShowcaseProfessionals` |
| Vitrine no prompt | Código | Sob demanda — não enviar catálogo em perguntas R0 |

## Copiado / adaptado do pro

| Pro | Paciente B2C |
|-----|----------------|
| `AgendaAudioRecorder` Premium (6 min) | `MAX_B2C_AUDIO_SECONDS=2400` (40 min, transcrição em janelas) + até 3 anexos no mesmo envio (`mode=bundle`) |
| `generateEvolution` + exames | `processHealthIntake` → `ClinicalSummary.structured` + `HealthProfile.healthPanorama` |
| Ester + PubMed/Perplexity | Assessor clínico; citações na UI **só** se o paciente pedir fontes |
| Ficha do paciente (pro) | Hub `/mapa-saude`: consultas, panorama, próximos, botão do assessor |

## Regras de produto

- Contexto **só** do `HealthProfile` ativo (titular/dependente) — sem multi-paciente do pro.
- Check-in diário (`DailyHealthCheck`): água, sono e qualidade, cor da urina, Bristol 1–7 e cor das fezes, minutos de atividade. Relógio via `POST /api/b2c/wearable-sync` (sessão do paciente) é complementar e nunca obrigatório.
- Relato (`HealthJournalEntry`): diário em palavras do paciente, separado da gravação da consulta. Texto até 12 mil caracteres ou áudio até 10 min (`POST /api/b2c/health-journal`, transcrição literal).
- Linha do cuidado (`buildCareTimeline`): relatos e consultas em ordem cronológica. O paciente escolhe o profissional (`HealthShareGrant`, só quem já tem reserva). A mesma linha alimenta o chat B2C e a Ester.
- Evidência: PubMed + Perplexity quando há opinião de risco ou o gerenciador marca problema (soon/urgent). Queries em inglês, sem PII; cota B2C ~40 buscas/mês/perfil. A resposta usa a evidência por dentro; a UI só mostra referências se o paciente pedir fontes.
- Linguagem leiga; não substitui consulta; urgência → emergência.
- Sanitizar textos com `sanitizeText` antes de persistir.

## Anti-alucinação (consulta e relato)

Adaptado do harness do profissional, sem transformar o relato em evolução.

- **Transcrição** (`transcribePatientMedia`): literal, temperatura 0, top-P 0.1, `[inaudível]` no que não deu para ouvir. Usada na consulta (`processHealthIntake`) e no relato (`POST /api/b2c/health-journal`). O agente financeiro continua com o transcritor próprio.
- **Consulta:** a segunda chamada só organiza o texto já transcrito (`PATIENT_INTAKE_EXTRACTION_POLICY` + `clinicalGenerationConfig`). `groundPatientIntake` compara com essa fonte: colapsa sigla expandida, tira método/sigla sem base das listas e tarefas, e anula nome ou especialidade que não aparecem. A explicação em linguagem leiga permanece. JSON inválido tenta de novo uma vez. Avisos voltam em `groundingWarnings` (toast).
- **Relato:** o texto salvo é a transcrição, não um resumo. Não há segunda redação.
- **Correção do paciente** no mapa (`updateHealthConsultationReview`, `updateHealthPanoramaReview`, `updateHealthJournalEntry`): Zod, sanitize, rate limit e perfil ativo. Itens apagados da consulta e frases apagadas do panorama ficam em `structured.review` / `structured.panoramaReview` (sem migração). O gerenciador e o próximo intake não recolocam essas frases no panorama.

Limite: a transcrição é do mesmo modelo. Palavra inventada já na transcrição ainda passa. A correção manual é a barreira final.

## Arquivos-chave

| Papel | Path |
|-------|------|
| Intake | `src/lib/b2c/health-intake.ts`, `src/app/api/b2c/health-intake/route.ts` |
| Chat | `src/lib/b2c/health-chat.ts`, `analyze-patient-health-question.ts` |
| UI | `HealthIntakePanel`, `HealthChatPanel`, `HealthMapClient` |
| Limites | `src/lib/b2c/schemas.ts` (`MAX_B2C_*`) |
| Evidência compartilhada | `src/lib/clinical-chat/evidence-search.ts` |

## Segurança

- Auth: `requireB2cPatientContext` (Patient.authUserId). Web usa cookie de perfil; o app envia Bearer e `x-health-profile-id`. Rotas `/api/v1/patient/*` e `/api/v1/whoami`.
- Rate limit: `B2C_HEALTH_INTAKE_RATE_LIMIT`, `B2C_HEALTH_CHAT_RATE_LIMIT`.
- Sem `NEXT_PUBLIC_` em chaves Gemini/Perplexity.
- RLS deny PostgREST nas tabelas B2C (acesso só via Prisma server).
