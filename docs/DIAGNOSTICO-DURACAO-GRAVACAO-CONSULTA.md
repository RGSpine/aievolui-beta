# Gravação de consulta no celular — diagnóstico de duração

Atualizado em 2026-11. Vale para o **Mapa de Saúde B2C** (`/mapa-saude/captar` →
`HealthIntakePanel` → `AgendaAudioRecorder`) e para a Nova Evolução do
profissional, que usam o mesmo componente.

## Resposta curta

**No Chrome Android e no PWA, com a tela acesa, 30–40 min por gravação.**
O que corta a gravação **não é o app** — é o sistema operacional suspendendo o
microfone quando a página vai para background ou o ecrã apaga.

| Cenário | Duração confiável | O que interrompe |
|---------|-------------------|------------------|
| Chrome Android, tela acesa | 30–40 min | Trocar de app, minimizar, atender ligação |
| PWA Android, tela acesa | 30–40 min | Idem |
| Safari iOS / PWA iOS | 15–20 min | Idem **e** o ecrã apagar (Safari antigo) |
| Desktop (aba visível) | 40–45 min | Aba em background por muito tempo |

> Diagnóstico por user-agent em `src/lib/recording-runtime-diagnosis.ts`
> (testes em `recording-runtime-diagnosis.test.ts`).

## Fase 1 — sobreviver à morte da aba (implementado)

O problema deixou de ser "quanto tempo o Chrome aguenta": agora, se a captura
morre, **o que já foi gravado não se perde**.

| Peça | Arquivo | O que faz |
|------|---------|-----------|
| Store de chunks | `src/lib/recording-chunk-store.ts` | Grava cada timeslice (1 s) em **OPFS** → **IndexedDB** → memória. Sessão indexada por `sessionId` + escopo. |
| Remontagem | `src/lib/recording-assemble.ts` | Junta os chunks e normaliza em **WAV PCM16 mono** (16 kHz; 8 kHz acima de 12 min) via `decodeAudioData`. Fallback: concatenação crua. |
| Recorder | `src/components/dashboard/AgendaAudioRecorder.tsx` | `ondataavailable` → `appendChunk` imediato. Nada fica só em RAM. Ao reabrir, lista sessões órfãs e oferece *Enviar essa gravação*. |
| Upload retomável | `src/app/api/b2c/health-intake/chunk/route.ts` | Pedaços de até 4 MB em `tmpdir`, `409 + resume` quando falta índice, `finalize` concatena e processa, `DELETE` limpa. Acima de 8 MB o painel B2C usa este caminho. |
| Armazenamento persistente | `requestPersistentStorage()` | `navigator.storage.persist()` ao montar o painel — evita despejo por quota. |

Limite honesto: chunks chegam a cada **1 s**, então o pior caso de perda é ~1 s
mais o trecho entre a última escrita e a morte do processo. Nunca a consulta
inteira.

## Por que antes parava em 6 min

Era **limite de produto**, não do navegador:

| Camada | Antes | Agora |
|--------|-------|-------|
| `MAX_B2C_AUDIO_SECONDS` | 360 s (6 min) | 2400 s (40 min) |
| `MAX_B2C_AUDIO_BYTES` (body) | 12 MB | 25 MB |
| `maxDuration` da rota | 120 s | 300 s |
| Transcrição | 1 chamada Gemini no arquivo inteiro | janelas de ~2 MB + concorrência 2 (`transcribeLongConsultation`) |
| Wake lock durante gravação | não existia | ativo + re-adquirido no `visibilitychange` |

## O que mudou no cliente (esta rodada)

1. **Wake lock com re-aquisição.** O `screen-wake-lock.ts` devolvia um handle
   morto depois de qualquer `visibilitychange`. Agora re-adquire sozinho ao
   voltar para a aba — sem isso o ecrã apagava e o Chrome cortava a captura.
2. **Detecção de morte da captura.** Escuta `ended` na `MediaStreamTrack` de
   áudio. Se o Android matar o stream, a UI sai de "Gravando…" e mostra um
   alerta em vez de ficar presa com o cronômetro correndo (o bug que fazia
   perder áudio silenciosamente).
3. **Stop sem recorder vivo.** Tocar no botão vermelho com o recorder já
   `inactive` agora reseta a UI — antes o `stop` nunca disparava.
4. **Checklist na tela** antes de gravar (tela acesa, silencioso, carregador,
   não trocar de app).

## O que ainda é risco conhecido

- **Troca de app durante a consulta = perda do trecho.** O `MediaRecorder` guarda
  o Blob em memória e o Android pode encerrá-lo. Mitigação real seria
  `Persistable Storage` + `File System Access`/OPFS por chunk no cliente. Não
  está implementado. **Recomendação prática: uma única gravação, tela acesa.**
- **iOS.** Sem suporte confiável para 30+ min. Grave em blocos.
- **Upload de 25 MB** depois da consulta precisa de rede boa. 40 min de Opus
  ≈ 15–19 MB; num 4G fraco, pode demorar.

## Como validar em 3 minutos antes da consulta

Ver `docs/SMOKE-GRAVACAO-CONSULTA-LONGA.md` — teste local (`npm run
test:b2c-long-recording`) + teste de 10 min no celular.

## Números de referência (bitrate real do MediaRecorder)

| Duração | WebM/Opus ~48 kbps | WAV 16 kHz (teste sintético) |
|---------|--------------------|------------------------------|
| 10 min | 3,6 MB | 36,6 MB |
| 20 min | 7,2 MB | 73,2 MB |
| 30 min | 10,8 MB | 109,9 MB |
| 40 min | 14,4 MB | 146,5 MB |

O cenário real (Opus) é passagem única até 4 MB (~14 min) e vira ~7 janelas de
~6 min a 40 min. O teste sintético usa WAV 16 kHz sem compressão — por isso
precisa de sample-rate baixo (~6 kHz) para caber nos 25 MB; ele exercita o
fatiamento, não o peso real do Opus, e o upload real cabe folgado.
