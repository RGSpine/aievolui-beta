---
name: clinical-strict-extraction-harness
description: >-
  Harness anti-alucinação das rotas clínicas de IA do AI.Evolui: extração estrita
  (só o que foi dito/escrito/legível), lacunas como null, temperatura 0 / top-P 0.1
  em todas as rotas de custo (Flash, Pro, DeepSeek) e checagem determinística de
  siglas e métodos sem base na fonte. Usar ao editar prompts ou chamadas LLM de
  Nova Evolução (áudio, anexos, continuação), Aprimorar com IA, transcrição em 2 fases,
  resumo do caso, tópicos do caso, métricas visuais ou importação de histórico.
  Gatilhos: alucinação, inventou termo, extração estrita, grounding, temperatura,
  "Não informado", null, sigla expandida, CID-10, harness.
---

# Harness de extração clínica estrita

Módulo canônico: [`src/lib/clinical-harness.ts`](../../../src/lib/clinical-harness.ts) (testes em `clinical-harness.test.ts`).

## Incidente de referência

Na ficha de um paciente com atraso do DNPM, em seu 1º atendimento de fisioterapia, os **Tópicos do caso** mostraram “Abordagem terapêutica baseada no **Conceito de Maturação Essencial (CME)**”. A profissional nunca disse esse nome. As causas foram:

- O prompt exigia 5–12 tópicos e pedia “linha de tratamento/objetivos globais”.
- A evolução era cortada em 500 caracteres, no meio da frase.
- A temperatura padrão (~1.0) estava em uso.
- Os verbos eram generativos (“reescreva”, “sugerida”).
- O modelo expandiu por conta própria a sigla falada.

A causa não foi o roteamento por custo: o mesmo padrão ocorre com o Pro.

## As 4 camadas (aplicar todas em qualquer rota clínica nova)

1. **Política no prompt** — injetar `CLINICAL_STRICT_EXTRACTION_POLICY` no system instruction (ou no topo do prompt).
   - **Permitido:** correção de fonética/ortografia, termo técnico **equivalente** ao dito (“dor na lombar” → lombalgia), CID-10 **só** para condição nomeada e reordenação.
   - **Proibido:** diagnóstico, metodologia, conceito, técnica, escala, objetivo, prognóstico, dose ou achado não ditos; expandir sigla cujo significado não foi dito; completar frase cortada ou inaudível; conhecimento externo.
2. **Amostragem determinística** — Gemini: `generationConfig: clinicalGenerationConfig({...})` (temperature 0, topP 0.1, não sobrescrevível); DeepSeek: `...CLINICAL_DEEPSEEK_SAMPLING`. Vale para Flash, Pro e DeepSeek: a economia de tokens decide **qual** modelo, nunca a criatividade.
3. **Schema com nulos** — o prompt pede `null` nativo do JSON para lacunas. O servidor passa por `normalizeLlmEvolutionCoreFields` (Zod `.nullable().optional()`), que converte `null` e placeholders (“Não informado”, “N/A”, “—”) em `""`. Assim a UI mantém o contrato de string, e os merges `data.campo || prev.campo` nunca trocam um valor real por um placeholder. No texto corrido, o tópico ausente é **omitido**.
4. **Verificação determinística (zero-LLM)** contra a fonte disponível:
   - `collapseUngroundedAcronymExpansions`: “Nome Inventado (CME)” vira “CME” quando a sigla está na fonte e a expansão não. Expansões universais (`KNOWN_CLINICAL_ACRONYMS`: LCA, AVC, DNPM, TDAH…) são preservadas.
   - `findUngroundedClinicalTerms`: aponta nomes próprios de método, conceito, técnica, escala ou teste e siglas que não estão na fonte. Ignora títulos em caixa alta e siglas estruturais (CID, HMA…).
   - Avisos voltam em `groundingWarnings` → toast na Nova Evolução (`notifyGroundingWarnings`).

## Onde cada rota aplica (fonte usada pela camada 4)

| Rota | Fonte | Modo |
|------|-------|------|
| Aprimorar com IA (`reviseEvolutionContent`) | texto enviado pelo profissional | `full` (colapsa + avisa) |
| Evolução por áudio em 2 fases | transcrição literal (fase 1) + evolução anterior | `full` |
| Evolução por áudio em chamada única | `transcricaoLiteral` (PASSO 1 do mesmo JSON) + evolução anterior | `full` + `weakSentenceWarnings`; sem literal (<40 caracteres) → `collapse-only` contra `termosLiterais` |
| Evolução só com anexos | `termosLiterais` + evolução anterior | `collapse-only` (fonte parcial → sem aviso de ausência) |
| Resumo e tópicos (`updatePatientSummary`) | conteúdo integral das últimas 10 evoluções | `filterGroundedBullets`: descarta tópico ou frase sem base |
| Métricas visuais / importação de histórico | — | só camadas 1–2 (número precisa estar escrito) |

## Regras de redação para quem editar prompts

- Use verbos de extração (“extraia”, “registre o que foi dito”), nunca “gere”, “sugira” ou “complete”.
- Não exija quantidade mínima de itens: tópicos vão de 0 a 12, e listas podem ficar vazias.
- Não corte a fonte no meio da frase; use `clipAtSentenceBoundary`.
- Nunca mande placeholders (“Diagnóstico: Não informado”) dentro do material enviado à IA; omita a linha.
- Correlação entre exame e áudio só quando o áudio citou a hipótese **e** o laudo traz conclusão escrita.

## Limites conhecidos

- Na chamada única, a `transcricaoLiteral` vem do **mesmo** modelo que redige. Um termo inventado que aparece também na transcrição passa pelo grounding. A transcrição-primeiro reduz esse risco, mas não o elimina; para fidelidade máxima, use 2 fases (fase 1 isolada).
- `weakSentenceWarnings` usa radicais de 5 letras e cobertura ≥ 25% em frases com 6 ou mais palavras de conteúdo. Afirmações curtas inventadas (ex.: “boa evolução motora”) não são detectadas.
- A última barreira é a revisão humana: correção da evolução, do resumo e dos tópicos na ficha. Itens removidos ficam em `rejected` e não voltam nas regenerações.

## LGPD no harness (não remova ao editar prompts)

- Injete **`CLINICAL_STRICT_EXTRACTION_POLICY_WITH_LGPD`** (extração estrita + regra de minimização) em toda rota que envia prontuário a provedor externo.
- Antes de mandar texto de evolução/documento: `minimizeForProvider(text, maxChars)` e, se houver log, `summarizeMinimization()` — **nunca** logue o conteúdo.
- Áudio bruto é estado intermediário (art. 15, I): `resolveAudioRetentionDays` (7 dias padrão, `LGPD_AUDIO_RETENTION_DAYS`, 0 = apagar no envio) + `isAudioPastRetention` no expurgo.
- Matriz completa: [`docs/LGPD-HARNESS-CONFORMIDADE.md`](../../../docs/LGPD-HARNESS-CONFORMIDADE.md) — lei-fonte: `ctresb/leis`, `federal/leis-ordinarias/2018/lei-13709-2018-08-14.md`.

## Skills que referenciam este harness
[`nova-evolucao-audio-api`](../nova-evolucao-audio-api/SKILL.md) · [`evolucao-audio-longo-transcricao`](../evolucao-audio-longo-transcricao/SKILL.md) · [`evolution-professional-action-items`](../evolution-professional-action-items/SKILL.md) · [`evolution-clinical-case-highlights`](../evolution-clinical-case-highlights/SKILL.md) · [`ai-orchestrator-token-economy`](../ai-orchestrator-token-economy/SKILL.md)
