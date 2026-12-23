# Smoke — gravação de consulta longa (B2C)

Roteiro curto para validar antes de uma consulta real. Dois níveis: **sem IA**
(segundos) e **com IA** (gasta tokens, mas prova ponta a ponta).

## 1. Local (máquina)

```bash
npm run test:b2c-long-recording                       # 5 min sintéticos, só planejamento
npm run test:b2c-long-recording -- --seconds=1800 --sample-rate=6000
npm run test:b2c-long-recording -- --seconds=600 --gemini   # transcreve de verdade
```

O que ele prova: janelas contíguas, cobertura total dos bytes, teto de 16
janelas e tamanho aceito pela rota (`MAX_B2C_AUDIO_BYTES`).

Interpretação:

| Cenário | Esperado |
|---------|----------|
| WAV 16 kHz, 30 min (34,6 MB) | ❌ rejeita — é o WAV cru, não é o formato real |
| WAV 6 kHz, 30 min (20,6 MB) | ✅ ~11 janelas, dentro do limite |
| WebM/Opus 48 kbps, 30 min (~11 MB) | ✅ ~6 janelas — é o caso real |

O `MediaRecorder` grava **WebM/Opus** (~0,35 MB/min), então o formato real é
~7× menor que o WAV do teste. O teste com WAV é conservador de propósito.

## 2. No celular (antes da consulta)

1. Abra `/mapa-saude` → **Captar** com o perfil ativo correto no seletor.
2. Toque no microfone e **negue** permissão uma vez: deve aparecer "Não foi
   possível acessar o microfone" e não travar.
3. Permita e grave **10 min** falando perto do microfone (pode ser leitura).
4. **Teste de sobrevivência (o mais importante da Fase 1)**: durante a
   gravação, troque de app por 30 s e volte, depois bloqueie/desbloqueie a tela,
   depois force o fechamento do Chrome pela bandeja de recentes.
   - Esperado: ao reabrir o painel, aparece o bloco âmbar **"Gravei X min
     antes de a captura parar"** com os botões *Enviar essa gravação* e
     *Descartar*.
   - O bloco só soma o tempo **até o último chunk persistido** (1 s de
     granularidade). Trocas de app curtas (5–10 s) costumam não interromper.
5. Pare. O processamento deve levar **~1–2 min para 10 min de áudio**. Acima de
   8 MB o upload vai em pedaços de 1,5 MB e a legenda mostra
   `Enviando o áudio… N%`.
6. Confira em **Consultas**: profissional, recomendações, orientações e
   tarefas batem com o que você falou.

## 3. Sinais de alerta

| Sintoma | Causa provável | Onde olhar |
|---------|----------------|------------|
| "Áudio muito grande" | >25 MB — codec pesado (alguns Android gravam em 256 kbps) | `MAX_B2C_AUDIO_BYTES`, `audio-recording-mime.ts` |
| Erro 504 após ~5 min | função bateu 300 s | `windows` no log `Consulta longa: transcrição em janelas` |
| "N trecho(s) da gravação não puderam ser transcritos" | uma janela falhou (não derruba a consulta) | `logger.warn` `Consulta longa: janela falhou` com o índice |
| Recomendações com fala do paciente | extração atribuiu `[A:]` ao profissional | prompt `hasSpeakerTurns` em `health-intake.ts` |

## 4. Como ver o custo

Cada janela grava um `AiUsageEvent` com `service: "b2c_intake_transcribe"` e
`meta.estimatedSeconds`. Uma consulta de 30 min ≈ 6 eventos.
