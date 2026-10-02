---
name: gravar-sessao
description: >-
  Plano legado da função Gravar sessão (ambient scribe 30–60 min, várias vozes,
  relato clínico vs memória de trivialidades). NÃO está implementada — estacionada
  por custo. Usar quando o humano disser gravar sessão, ativar gravar sessão,
  gravar atendimento, sessão inteira, ambient scribe, diarização de consulta,
  memória de trivialidades, ou perguntar GPU/STT/tokens para sessão longa.
  Não confundir com a Nova Evolução ditada (2–6 min).
---

# Gravar sessão (legado)

Documento canónico: [`docs/SESSION-RECORDING-PLAN.md`](../../../docs/SESSION-RECORDING-PLAN.md).

Ler o documento **inteiro** antes de responder ou de escrever código.

## Estado

| | |
|---|---|
| Produto | **Não existe** na UI nem na API |
| Motivo | Custo Gemini/STT + peso serverless (300 s, 40 MB, fila, storage PHI) |
| Áudio oficial | Nova Evolução **ditada** — skill `nova-evolucao-audio-api` (máx. 6 min Premium) |
| Palavra-chave | `gravar sessão` → explicar / lembrar o plano |
| Ordem de construir | `ativar gravar sessão` → só então implementar |

## O que fazer em cada gatilho

**`gravar sessão`** (e sinónimos: gravar atendimento, sessão de 30/40/60 min, ambient scribe):

1. Carregar este plano.  
2. Resumir estado, classes A/B/C, riscos de gasto/peso e que **não há GPU no caminho recomendado**.  
3. **Não implementar.** Não criar rotas, UI, tabelas nem flags “escondidas” no produto.

**`ativar gravar sessão`** (ou “implementar gravar sessão”, “começar a construir gravar sessão”):

1. Relê [`docs/SESSION-RECORDING-PLAN.md`](../../../docs/SESSION-RECORDING-PLAN.md).  
2. Implementar **apenas Fase 1 / classe A**: 15 min, 2 falantes, Flash no áudio, Pro só no texto clínico, reutilizar `direct-uploads` + `EvolutionProcessingJob`.  
3. Consentimento LGPD; revisão humana obrigatória; apagar áudio após o job.  
4. Instrumentar tokens por serviço no mesmo trabalho.  
5. Não abrir 40–60 min, não contratar GPU, não alterar o timer da ditada (2/3/6 min).

## Regras que não mudam

- Funil: ASR/diarização → papéis → clínico | trivial | ruído → evolução JSON atual.  
- Trivia só com **opt-in**; nunca no PDF.  
- **Pro nunca recebe 30–60 min de áudio.**  
- Classe B (STT gerido) só depois do piloto. Classe C (GPU) só se B for inviável.  
- Rate limit atual (15/min, 60/h) **não** orça tokens — sessão longa precisa de cota de minutos + `AiUsageEvent`.

## Não misturar

| Pedido | Skill / doc |
|--------|-------------|
| Gravar / processar evolução ditada | `nova-evolucao-audio-api` |
| Áudio 4–6 min, job `202`, worker | `evolucao-audio-longo-transcricao`, `docs/hybrid-audio-mvp.md` |
| Sessão inteira da sala | **esta skill** |
