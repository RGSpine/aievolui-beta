---
name: ai-orchestrator-token-economy
description: >-
  Orquestrador de IA e economia de tokens do AI.Evolui: classificação R0/R1/R2,
  zero-LLM (léxico, taxonomia, templates, Prisma), cache semântico só R0,
  Modelo_Economico (Flash/DeepSeek) vs Modelo_Avancado (Pro), laudo/evolução
  em 2 fases, DeepSeek condicional no B2C. Usar ao editar health-manager,
  health-chat, health-intake, generateEvolution, clinical-chat, documentos IA,
  agenda intake ou ao desenhar novos fluxos LLM.
  Gatilhos: economia de tokens, orquestrador, cache semântico, risco 0, Flash vs Pro,
  DeepSeek condicional, reuso de termos, AiUsageEvent.
---

# Orquestrador de IA — economia de tokens

## Fonte canônica

Ler e seguir: [`docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md`](../../../docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md).

Billing por request: [`docs/AI-BILLING-RATE-LIMIT.md`](../../../docs/AI-BILLING-RATE-LIMIT.md).

## Decisão rápida

1. Classificar **R0 / R1 / R2** (intenção de produto, não só “parece clínico”).
2. Tentar **zero-LLM**: `scheduling-command-terms`, `clinical-taxonomy`, `UserDocumentTemplate`, `ClinicalSummary`/`HealthTask`, FAQ canônico.
3. R0: `search_semantic_cache` (sim > 0.90) no Redis — sem PHI.
4. Rota: Flash/DeepSeek = econômico; Pro = redação clínica; evidência só com analyze + cota.
5. Documento/evolução/laudo: extrair → Zod/sanitize → redigir (nunca 1 shot com áudio no Pro).

## Anti-padrões

- Chamar `runPatientHealthManager` (Flash+DeepSeek) em FAQ de tarefa/agenda B2C.
- Mandar vitrine de 20 profissionais em pergunta que não pede profissional.
- Pro no áudio bruto; cache de texto clínico do paciente.
- Tratar rate limit por request como orçamento de tokens.
- Achar que a rota econômica justifica criatividade: toda rota clínica (Flash, Pro ou DeepSeek) usa a mesma política e a mesma amostragem.
  - Gemini: `clinicalGenerationConfig()` (temp 0, top-P 0.1). DeepSeek: `CLINICAL_DEEPSEEK_SAMPLING`.
  - Há verificação zero-LLM de grounding — ver [`clinical-strict-extraction-harness`](../clinical-strict-extraction-harness/SKILL.md). Ela não custa tokens; `termosLiterais` acrescenta poucos tokens de saída.

## Fases

**Fase A (B2C) entregue:** `orchestrator-risk.ts`, `r0-operational-reply.ts`, `canonical-faq.ts`, `manager-refine-policy.ts`, gates em `health-chat` / `health-manager`.

**Fase B (B2C) entregue:** `semantic-cache.ts` (seed + Redis), `ai-usage.ts`, FAQ expandido, telemetria em intake/manager/chat.

**Fase C (MVP) entregue:** `src/lib/ai-orchestrator/` — risco pro, rotas de modelo, pipeline extract→validate→draft, orçamento soft de tokens; Ester + evolução 2 fases integrados.

Import preferido: `import { … } from "@/lib/ai-orchestrator"`.
