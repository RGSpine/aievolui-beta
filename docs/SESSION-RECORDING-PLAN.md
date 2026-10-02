# Gravar sessão — atendimento inteiro (30–60 min)

**Estado: legado / estacionado.** Não há UI, rota nem job desta função. Motivo: custo e peso (tokens, timeout, storage) no momento atual. A Nova Evolução ditada (até 6 min no Premium) permanece o único fluxo oficial de áudio clínico.

**Palavra-chave no sistema:** `gravar sessão` (consulta deste plano).  
**Ordem de construir:** `ativar gravar sessão` — só então o agente implementa, começando pela Fase 1.

Skill que carrega isto: [`.cursor/skills/gravar-sessao/SKILL.md`](../.cursor/skills/gravar-sessao/SKILL.md).

Documentos irmãos: [`hybrid-audio-mvp.md`](./hybrid-audio-mvp.md) (jobs da ditada atual), [`AI-BILLING-RATE-LIMIT.md`](./AI-BILLING-RATE-LIMIT.md) (teto por request, não por token).

---

## 1. Classificação da recomendação

O chat anterior descreveu três caminhos. Isto é o veredicto operacional.

| Classe | Nome | Infra extra além de Vercel + Supabase + domínio | Quando usar | Decisão |
|--------|------|--------------------------------------------------|-------------|---------|
| **A** | Só Gemini no áudio | Nenhuma | Piloto ≤15 min, 2 falantes | **Fase 1 — agora, se avançarmos** |
| **B** | Híbrido: STT gerido + LLM | 1 API de fala (Deepgram / AssemblyAI / Google STT). **Sem GPU nossa** | 30–60 min, 3 vozes, qualidade de “quem falou” | **Alvo de produção** |
| **C** | WhisperX / pyannote self-host | Worker com **GPU** (Modal, RunPod, Fly GPU) + fila | LGPD on-prem, volume alto, ou recusar STT EUA | **Só se B ficar caro ou juridicamente inviável** |

**Recomendação vigente:** A para medir custo e troca de papéis; B para produto; C não entra no desenho inicial.

O valor da Evolui continua no prontuário, revisão humana e LGPD — não em treinar ASR.

```
Fase 1 (A)     → sem GPU, sem serviço novo
Fase 2 (B)     → API de STT (SaaS), ainda sem GPU
Fase 3 (B+)    → cotas + memória de trivialidades
Caminho C      → GPU só se decidirmos self-host
```

---

## 2. O que o ambiente atual já cobre

Não precisamos de domínio novo, projeto Supabase novo nem GPU para o piloto.

| Peça já existente | Serve para sessão longa? |
|-------------------|--------------------------|
| Vercel + `www.aievolui.com.br` | App, rotas, `maxDuration = 300` no worker de evolução |
| Supabase Auth + Prisma | Sessão, tenant, jobs (`EvolutionProcessingJob`) |
| Bucket `direct-uploads` (privado, 40 MB) | Upload direto do browser; worker baixa e apaga |
| Kick + cron `/api/cron/evolution-jobs` | Já processa áudio > ~3 min sem prender o POST |
| Gemini Pro + Flash (`GEMINI_API_KEY`) | Transcrição multimodal e nota clínica |
| DeepSeek | Só **depois** do texto; não ouve áudio |
| Upstash Redis | Rate limit por request (15/min, 60/h) — **não** orça tokens |

Teto que **já bloqueia** 30–60 min hoje (de propósito):

- Planos: Básico 2 min, Profissional 3 min, Premium **6 min** (`plan-limits.ts`)
- Arquivo: **40 MB** (`MAX_AUDIO_BYTES`)
- Função: **300 s** de parede; timeout Gemini sobe até 285 s
- Worker: **1 job por invocação**
- Cron Vercel: 1×/dia (Hobby); o processamento rápido depende do **kick**

---

## 3. GPU: precisa ou não?

**Não, para A e B.**

GPU entra só se rodarmos WhisperX + pyannote **nós mesmos**. APIs de STT (Deepgram, AssemblyAI, Google) já têm GPU do lado delas; pagamos **por minuto de áudio**, como pagamos Gemini.

| Pergunta | Resposta |
|----------|----------|
| Piloto 15 min com Flash no áudio? | Sem GPU, sem API nova |
| Produção 40–60 min com diarização estável? | API de STT **ou** GPU. Preferir API |
| Consultório quer zero dado de voz fora do Brasil? | Aí sim avaliar C (GPU + região) ou Google STT em região UE/BR se disponível |

Custo típico de GPU ociosa (ordem de grandeza, 2026): US$ 0,40–2,00/hora se deixarmos uma instância ligada. Para volume baixo, **API de STT sai mais barata e simples** do que manter GPU.

---

## 4. Riscos de gasto (o que pode estourar a fatura)

Hoje o teto é **número de chamadas**, não tokens. Uma sessão de 60 min no Pro com áudio + *thinking* pode custar **ordens de magnitude** mais que uma ditada de 6 min, e ainda conta como **1 request**.

### 4.1 Contas de referência (Gemini, ~32 tokens de áudio / segundo)

| Cenário | Tokens de áudio (input) | Risco de fatura | Comentário |
|---------|-------------------------|-----------------|------------|
| Ditada atual 6 min, Flash/Pro | ~11,5 k | Já conhecido | Fluxo oficial |
| Piloto 15 min, **só Flash** no áudio | ~28,8 k | Baixo (~centavos de dólar) | Fase 1 |
| 60 min, **Pro no áudio + thinking** | ~115 k + thinking | **Alto e imprevisível** | Proibido no desenho |
| 60 min STT gerido + Flash classifica + **Pro só no resumo** | Áudio **não** vai ao Pro | Controlável | Fase 2 |

Preços Gemini mudam; o ponto não é a casa decimal, é a regra:

> **Nunca mandar 30–60 min de áudio para o Gemini 2.5 Pro.**  
> Flash (ou STT) ouve; Pro recebe texto clínico já filtrado.

### 4.2 Volume mensal (para sentir o peso)

Hipótese: 10 profissionais × 4 sessões longas/dia × 40 min × 20 dias úteis = **32 000 min/mês**.

| Motor | Ordem de grandeza / mês (só fala) |
|-------|-----------------------------------|
| Flash no áudio bruto (A em escala) | Dezenas a baixa centena de USD + risco de timeout |
| STT gerido (~US$ 0,005–0,016 / min) | ~US$ 160–500 |
| GPU própria 24/7 | Aluguel da placa **mesmo sem consultas** + ops |

Isso **não** inclui Pro da nota, Ester, documentos, nem *thinking*. Sem cota por plano, um tenant Premium com o toggle aberto pode sozinho puxar esse volume.

### 4.3 O que já temos vs o que falta no billing

| Controlo | Estado | Precisa para sessão longa? |
|----------|--------|----------------------------|
| `AI_RATE_LIMIT_PER_MINUTE` / `_HOUR` | Ativo | Insuficiente (1 sessão = 1 hit) |
| Minutos de áudio no plano | Só **por gravação** (2/3/6) | Sim: teto **mensal** de minutos longos |
| Tokens por serviço (`usageMetadata`) | Não existe | Sim: tabela por `jobId` + `service` |
| Fail-closed se Redis cair | Rotas de IA em produção | Manter |

Instrumentação mínima (quando implementar): evento `AiUsageEvent` com `service` (`stt` \| `role_label` \| `clinical_note` \| `trivia`), `model`, `inputTokens`, `outputTokens`, `audioSeconds`. Cortar o job se passar o orçamento **antes** da chamada Pro.

---

## 5. Riscos de peso (CPU, RAM, timeout, storage)

Não é só dinheiro. Sessão longa **pesa** no serverless e no browser.

| Recurso | Limite atual | O que acontece em 15 / 40 / 60 min |
|---------|--------------|-------------------------------------|
| Duração da função Vercel | 300 s | 15 min Flash: cabe com folga se o job já existir. 40–60 min Gemini num único request: **provável timeout** |
| RAM da função | Plano Vercel (tipicamente 1–3 GB) | Worker hoje faz **download + base64 em memória**. 40 MB → ~53 MB base64 + modelo. Um arquivo cabe; **dois jobs pesados em paralelo** no mesmo isolate são o risco |
| Body / upload | 40 MB no bucket e na API | WebM de fala ~0,3–0,6 MB/min. 15 min costuma passar; **60 min pode encostar ou estourar** se o codec for pesado (wav, alta taxa) |
| Storage Supabase | Objeto privado + delete após job | Se o worker falhar no meio, o áudio **fica**. Sem TTL/cron de lixo, storage cresce com PHI |
| Browser | Tab + MediaRecorder | 60 min num único Blob: risco de OOM no telemóvel. Precisa **chunk** (vários blobs) no cliente |
| Fila | 1 job / kick | 10 profissionais a gravar ao mesmo tempo = fila. Sem Inngest/Trigger, o kick atual **não escala** para dezenas de sessões simultâneas |
| Cron | 1×/dia | Rede de segurança lenta. Jobs longos dependem do kick; se o kick falhar, o áudio espera até de madrugada |

Peso **que não aparece na Vercel**:

- Gemini Files API (se abandonarmos inline base64): o ficheiro vive horas na Google — política de retenção + apagar após uso.
- STT gerido: o áudio sai do nosso Storage para o fornecedor — DPA / região / retenção.

---

## 6. O que teria de ser criado além do stack atual

### 6.1 Fase 1 (classe A) — ainda dentro da casa

Nada de GPU, nada de fornecedor novo. Trabalho é **produto + limites**, não infra.

- Modo separado “Gravar atendimento” (não reutilizar o timer de 6 min da ditada).
- Consentimento LGPD na sala (voz de paciente e acompanhante).
- Teto duro: **15 min**, 2 falantes, só planos altos / admin.
- Flash no áudio; Pro **só** no texto clínico filtrado.
- Reutilizar `direct-uploads` + `EvolutionProcessingJob` + kick.
- Preferir Gemini Files API em vez de base64 se o ficheiro passar ~20 MB (mesma `GEMINI_API_KEY`).
- Apagar o objeto no Storage após SUCCEEDED/FAILED (já é a intenção do worker atual).
- Contabilizar tokens da resposta Gemini por job.

**Opcional nesta fase (ainda sem GPU):** plano Vercel Pro se ainda estivermos no Hobby e precisarmos de mais concorrência / crons — o projeto **já tem vários crons**, então isto pode já estar resolvido.

### 6.2 Fase 2 (classe B) — um serviço novo, sem GPU

| Novo | Para quê | Substitui GPU? |
|------|----------|----------------|
| Deepgram / AssemblyAI / Google Cloud STT | Transcrição + diarização SPEAKER_00/01/02 | Sim |
| Chave no servidor (sem `NEXT_PUBLIC_`) | Billing e DPA | — |
| Chunks 5–8 min no worker | Caber em 300 s e controlar tokens | — |

Ainda **não** precisamos de:

- Kubernetes
- GPU
- Segundo domínio
- Outro banco

**Talvez** precisemos (avaliar quando houver >1 sessão longa a processar ao mesmo tempo):

| Extra | Motivo |
|-------|--------|
| Inngest / Trigger.dev / fila dedicada | Jobs > 5 min, retry, não depender do kick + `maxDuration` 300 s |
| Vercel Fluid / função maior | RAM se ainda carregarmos o áudio inteiro em base64 |
| Política de retenção no Storage | TTL 24–72 h + cron de limpeza se o job morrer |

### 6.3 Fase 3 / caminho C — só se o volume ou o jurídico pedirem

| Extra | Quando |
|-------|--------|
| Worker GPU (Modal / RunPod / Fly) | Self-host WhisperX + pyannote |
| Fila + storage de chunks | 60 min estáveis, vários tenants |
| Região do STT / GPU no Brasil ou UE | Exigência contratual de dado de voz |
| Tabela de memória de trivialidades | Opt-in; **não** vai no PDF |

---

## 7. Pipeline alvo (para não misturar com a ditada)

```
[Sala] MediaRecorder em chunks
  → PUT Supabase Storage (já existe)
  → job assíncrono (já existe)

Fase 1: Gemini Flash no áudio → Speaker 1/2 + turnos
Fase 2: STT+diarização (API) → SPEAKER_00/01/02

  → Flash: papel (profissional / paciente / acompanhante)
        + clínico | trivial | ruído
  → Pro: só texto clínico → JSON de evolução atual
  → trivial opt-in: lista curta no paciente, fora do PDF
  → profissional revisa obrigatoriamente
  → apagar áudio
```

A ditada de 2–6 min **não muda**.

---

## 8. Falhas que o desenho assume

| Falha | Gravidade | Mitigação |
|-------|-----------|-----------|
| Troca profissional ↔ paciente | Alta (prontuário errado) | Revisão + “trocar rótulo” |
| Acompanhante fundido no paciente | Alta | `max_speakers=3` na Fase 2 |
| Timeout 300 s em 40–60 min | Alta | Chunks; nunca 1 request Pro+áudio |
| Estouro de 40 MB | Média | Codec baixo bitrate; chunks |
| Áudio órfão no Storage | Alta (LGPD) | TTL + cron delete |
| Fatura Pro+thinking | Alta | Orçamento por serviço; Pro só no resumo |
| STT fora do Brasil | Jurídica | DPA; caminho C se o contrato exigir |
| Fila congestionada | Média | Cap de jobs longos simultâneos por tenant |

---

## 9. Decisão de implementação (quando for para construir)

1. **Não ligar 60 min** no plano Premium sem cota mensal e sem orçamento de tokens.  
2. **Primeiro entregável:** Fase 1 / classe A (15 min, Flash, 2 falantes, infra atual).  
3. **GPU:** não contratar. Reavaliar só se recusarmos STT gerido.  
4. **Segundo entregável:** classe B (API de STT) quando o piloto mostrar troca de papéis ou timeout.  
5. Instrumentar `usageMetadata` **no piloto**, senão não saberemos o custo real.

Critério para sair de A → B: taxa de troca de papéis inaceitável, ou jobs a bater 285–300 s, ou custo Flash-no-áudio > custo de STT no mesmo volume.

---

## 10. Intenção de produto (o que a função deve resolver)

Não é “alongar o timer da Nova Evolução”. É um **ambient scribe**: gravar a sala e destrinchar falas.

Na mesma faixa de áudio convivem:

1. Perguntas e explicações do profissional  
2. Respostas, queixas e relatos do paciente  
3. Acompanhante (confirma, contradiz, fala por cima)  
4. Sobreposição, tosse, ruído  
5. Conversa casual (rapport) — lixo do prontuário; ouro se o profissional ligar **memória de trivialidades**

Saída desejada: transcrição fiável + relato clínico **resumido** no JSON de evolução atual. Trivia só com opt-in, **fora do PDF**, para puxar conversa na próxima consulta.

```
Áudio 30–60 min
  → ASR + diarização (quem falou)
  → papéis (profissional / paciente / acompanhante)
  → clínico | trivial | ruído
  → nota + evolução   |   memória de rapport (opt-in)   |   descartar
```

---

## 11. Open source de referência (não reinventar ASR)

| Projeto | Utilidade |
|---------|-----------|
| [WhisperX](https://github.com/m-bain/whisperX) + [pyannote 3.1](https://huggingface.co/pyannote/speaker-diarization-3.1) | Transcrição + SPEAKER_00/01; **não cabe na Vercel** |
| [OpenScribe](https://github.com/Open-scribe/OpenScribe) (MIT) | Next.js + Whisper local; diarização fraca |
| [Open Medical Scribe](https://github.com/BirgerMoell/open-medical-scribe) | Providers trocáveis + sidecar pyannote — melhor blueprint |
| [Clinical-Whisper-Pipeline](https://github.com/czhou732/Clinical-Whisper-Pipeline) | Papéis entrevistador/sujeito, local |
| [iterative-llm-clinical-transcription](https://github.com/amarie-research/iterative-llm-clinical-transcription) | WhisperX → LLM mapeia papéis e corrige ASR |

Valor da Evolui: prontuário, artefactos, revisão humana, LGPD.

---

## 12. Competência dos modelos que já usamos

| Tarefa | Gemini 2.5 Flash | Gemini 2.5 Pro | DeepSeek |
|--------|------------------|----------------|----------|
| Ditada 6 min (hoje) | Bom | Bom, mais caro | Não ouve áudio |
| Diarizar 3 vozes + overlap | Regular | Um pouco melhor, instável | Não |
| Mapear SPEAKER → papéis **no texto** | Bom | Bom | Bom |
| Clínico vs casual | Bom | Melhor no ambíguo | Bom se o texto estiver limpo |
| Evolução + CID + artefactos | Arriscado sozinho | **Sim — dono disto** | Fallback de texto |

Competentes para a **nota**. Fracos sozinhos para “quem falou o quê” em 60 min.

---

## 13. Controlo de tokens por serviço (quando implementar)

| Serviço | Modelo | Orçamento | Como limitar |
|---------|--------|-----------|--------------|
| STT + diarização | Fora do Gemini (Fase 2) | $/minuto | Teto de minutos/mês no plano |
| Papéis + clínico/trivial | **Flash** | Janelas de 5–8 min | Map-reduce; nunca 60 min de uma vez |
| Evolução estruturada | **Pro** | Só o resumo clínico (~2–6 k tokens) | Sem áudio; `maxOutputTokens` baixo |
| Memória de trivialidades | Flash, **só opt-in** | 1 chamada, lista curta | Não entra no chat/Ester sem toggle |

Tabela `AiUsageEvent`: `service`, `model`, `inputTokens`, `outputTokens`, `audioSeconds`, `jobId`.

---

## 14. Entregável vs limitado vs falhas de produto

**Dá para entregar (quando ativar):** gravação longa com job; relato clínico no formato Evolui com revisão; filtro clínico vs casual; opt-in de rapport.

**Fica limitado:** identidade real sem amostra de voz; 4+ vozes / criança / TV; transcrição jurídica verbatim; nota automática sem validação do profissional.

**Falhas de produto:** troca de papéis; acompanhante = paciente; overlap; alucinação de termo clínico; casual no PDF; timeout/40 MB; custo Pro+áudio.

---

## 15. Como “ativar” no futuro

1. O humano escreve **`ativar gravar sessão`** (ou equivalente explícito: “implementar gravar sessão”).  
2. O agente lê esta skill + este documento **antes** de código.  
3. Entrega só a **Fase 1 / classe A** (15 min, Flash, 2 falantes, infra atual).  
4. Não abre 40–60 min, não contrata GPU, não mexe no timer da ditada.  
5. Instrumenta tokens no mesmo PR.

Até essa frase, qualquer menção a `gravar sessão` é **consulta ao legado**, não licença para implementar.
