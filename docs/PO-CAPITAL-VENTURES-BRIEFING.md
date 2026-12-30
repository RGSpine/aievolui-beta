# AI.Evolui — Briefing de Product Owner para Venture Capital

> **Versão:** 1.0 · **Data:** 24/11/2026
> **Autor:** análise de PO a partir do código-fonte e da documentação do repositório `aievolui-beta`
> **Confidencial — material de captação.** Não distribuir sem autorização.
>
> ⚠️ **Leia antes de enviar a um fundo:** este documento separa rigorosamente **o que está comprovado no repositório** (produto, arquitetura, preços, conformidade) de **o que só o fundador pode confirmar** (tração, MRR, sócios, CNPJ, meta de captação). Os trechos com `[A PREENCHER]` estão marcados no fim de cada seção, para que você não seja pego em contradição numa diligência.

---

## 0. Sumário executivo (one-pager)

**AI.Evolui** é o **copiloto de saúde dos dois lados do cuidado** no Brasil: para o profissional gera a evolução clínica a partir da gravação da consulta (com revisão humana obrigatória) e organiza agenda, financeiro e documentos; para o paciente, o **Mapa de Saúde** transforma exames, laudos e áudios em um plano claro, com triagem de sinais de alarme e marcação de consulta.

- **Setor:** HealthTech / SaaS clínico + PWA paciente (B2B2C) — Brasil, em português, stack nativa para LGPD.
- **Problema que o MVP resolve:** o profissional de saúde brasileiro gasta 30–90 min por dia digitando prontuário fora do expediente, e o paciente sai da consulta sem entender o próprio plano de cuidado. O AI.Evolui fecha esse ciclo em um produto só.
- **Modelo de receita:** assinatura SaaS recorrente em 5 tiers (Básico R$ 18,90 → Clínica R$ 273,70/mês), com anual, checkout via Stripe; receitas secundárias previstas em marketplace de agenda (yield) e afiliados de farmácia, além de emissão de NFS-e como facilitador.
- **Estágio de produto:** **MVP completo em produção** — captação de áudio, transcrição/estruturação com IA, agenda, financeiro com caixa e comissão, documentos clínicos, NFS-e, app mobile (Expo) e módulo B2C com triagem clínica determinística.
- **Estágio comercial (real, medido em 24/11/2026):** 24 contas criadas · **476 evoluções clínicas geradas** · 184 pacientes · 478 consultas agendadas · **6 profissionais em uso ativo como parceiros/influencers** · **1,0 cliente pagante (MRR R$ 87,90 — o próprio fundador)**. O produto roda de verdade; a **monetização ainda não começou**.
- **Estrutura:** Guanaes Tecnologia Ltda. (CNPJ 64.712.746/0001-00), Ltda, **sede em São Paulo/SP**, **1 sócio em dedicação integral**.
- **Valuation de referência (pré-valor, pré-receita):** **R$ 2,0 M – 3,5 M** → captação-alvo **R$ 600–750 k por 20–23%** (SAFE com cap). Metodologia e benchmarks em §4.4.
- **Material de investimento:** este briefing; o deck é o próximo entregável (§4.1).

---

## 1. Nome, setor e proposta

### 1.1 Identidade

| Item | Evidência no repositório |
|---|---|
| Marca comercial | **AI.Evolui** (`SITE_NAME` em `src/lib/seo/site-config.ts`) |
| Domínio / produto em produção | **https://www.aievolui.com.br** |
| Publisher declarado | **Spine Labs** (`ORGANIZATION_NAME`, `public/llms.txt`) |
| Entidade para fins de LGPD/DPO | **Guanaes Tecnologia Ltda. — CNPJ 64.712.746/0001-00** (Política de Privacidade) |
| Contatos oficiais | contato@ · suporte@ · privacidade@aievolui.com.br |

> ⚠️ **Ponto de atenção para a diligência:** existem dois nomes no material público — "Spine Labs" (publisher) e "Guanaes Tecnologia Ltda." (DPO/CNPJ). Um fundo vai perguntar **qual é a PJ contratante e qual é a PJ proprietária do IP**. Recomendo unificar a narrativa antes da primeira reunião (§3).

### 1.2 O setor, em uma frase

**HealthTech de prontuário assistido por IA e continuidade do cuidado**, competindo no espaço de "documentação clínica + gestão de consultório" (contra Feegow, Ninsaúde, iClinic, Amplimed e similares), com uma diferenciação estrutural: **não vende só software para o consultório, vende o elo entre consultório e paciente.**

### 1.3 O problema (validado na prática clínica brasileira)

1. **Sobrecarga documental.** A transcrição de consulta é o gargalo que empurra o profissional a "fazer prontuário em casa". O AI.Evolui ataca com gravação por voz → evolução estruturada em seções clínicas, **revisada e assinada pelo profissional** (a IA nunca assina).
2. **A consulta termina na porta.** O paciente sai com instruções na memória e um laudo ilegível. O Mapa de Saúde traduz o laudo, organiza tarefas, guarda o relato e **detecta sinais de alarme** para escalar ao profissional.
3. **Fragmentação.** Evolução, agenda, financeiro e documentos vivem em sistemas distintos; o AI.Evolui os unifica em torno do mesmo paciente ("dentro do consultório, a pessoa é uma só").

### 1.4 Para quem

- **ICP primário (B2B):** profissionais autônomos e pequenas clínicas multiprofissionais de **medicina, nutrição, psicologia, odontologia, fisioterapia e demais áreas que documentam cuidado** — 1 a 10 profissionais. Planos Consultório (até 5 acessos) e Clínica (até 10) cobrem a equipe.
- **ICP secundário (B2C):** o **paciente** do profissional — entra gratuito no Mapa de Saúde por convite, o que cria um canal de aquisição B2B2C com CAC marginal próximo de zero.

### 1.5 Modelo de receita

**Primária — SaaS recorrente (mensal/anual, Stripe):**

| Plano | Mensal | Anual (equiv./mês) | Limites-chave |
|---|---|---|---|
| Básico | **R$ 18,90** | R$ 15,12 | 20 evoluções/mês · 10 pacientes · áudio 2 min |
| Profissional | **R$ 49,90** | R$ 39,90 | 80 evoluções · 100 pacientes · áudio 3 min |
| Premium | **R$ 87,90** | R$ 69,90 | Evoluções e pacientes ilimitados · áudio 6 min · análise de imagens · Ester (chat clínico) · assistente financeiro |
| Consultório | **R$ 159,80** | R$ 127,84 | Conta de equipe, até 5 acessos simultâneos |
| Clínica | **R$ 273,70** | R$ 218,96 | Conta de equipe, até 10 acessos simultâneos |

Fonte: `src/lib/plan-pricing-display.ts`, `src/lib/plan-limits.ts`. Trial de 14 dias no Básico; plano gratuito **descontinuado** (legado em migração).

**Secundárias (roadmap com terreno já preparado no código):**

- **Marketplace de agenda com yield** — vitrine de horários com desconto e reserva online (`ShowcaseInquiry`, `ScheduleSlot`, `/vitrine`, `/buscar`, `/reservar`).
- **Afiliados de farmácia/marketplace** — comparador de preços em `commerce.compare_prices`, **sem nada de medicamento controlado**; receita = comissão (`docs/ONDA-2-3-WHATSAPP-AFILIADOS.md`).
- **Facilitador fiscal** — emissão de NFS-e por consultório PJ (integração Notaas), posicionamento de "software que resolve a burocracia".

**Custo variável unitário (o que o fundo vai perguntar):** cada evolução passa por IA (Gemini Pro/Flash + fallback DeepSeek) em pipeline de 2 fases; há orçamento diário de tokens por tier (Básico 80k / Profissional 250k / Premium 800k) e cache semântico. → **Falta o número que importa: custo médio de IA por evolução e por mensagem B2C.** Prioridade #1 antes da diligência técnica (§4.3).

### 1.6 Diferenciais defensáveis (moats em formação)

1. **Harness clínico anti-alucinação** com auditoria zero-LLM (`auditClinicalText`), política de extração estrita e grounding warnings — é o que permite vender IA clínica sem assumir risco de erro.
2. **Motor de triagem determinístico** (não-LLM) com hierarquia de fontes: prontuário (peso 1.00) > diretrizes (0.95) > laudo (0.80) > relato do paciente (0.50), e **Red Flag Detector** com severidades CRITICAL/HIGH/MEDIUM que trava orientação de exercício e escala para emergência. Isso é auditável — diferencial regulatório real.
3. **B2B2C de verdade:** o paciente do cliente vira usuário do produto, gerando retenção e dados de retorno.
4. **LGPD como engenharia, não como footer:** serviço role só no servidor, DOMPurify, Zod em toda rota, rate limit fail-closed em produção, minimização antes de enviar ao provedor, retenção de áudio configurável (padrão 7, máx. 30 dias).
5. **Multicanal em construção:** web + PWA + app nativo (Expo SDK 54, bundle `com.aievolui.app`) + agente no WhatsApp reaproveitando o **mesmo Command Bus** (a mensagem executa o mesmo comando do app, mesma autorização).

---

## 2. Tração e validação

### 2.1 O que está comprovadamente construído (evidência de execução)

| Capacidade | Status | Evidência |
|---|---|---|
| Transcrição + evolução clínica por áudio (até 6 min), texto e anexos | ✅ Produção | `docs/DIAGNOSTICO-DURACAO-GRAVACAO-CONSULTA.md`, `hybrid-audio-mvp.md` |
| Fallback de modelo (Gemini → DeepSeek) e pipeline 2 fases | ✅ | `src/lib/evolution-llm-fallback.ts` |
| Agenda com confirmação, recorrência, pacotes de tratamento, projeção financeira | ✅ | `docs/AGENDA-FASE-1..5-*.md` |
| Financeiro: caixa, vínculo a consulta, planos de atendimento, comissão por profissional | ✅ | `src/lib/finance/*`, testes de RBAC |
| Documentos clínicos gerados por IA + pasta de exames | ✅ | `src/app/actions/generated-documents.ts` |
| NFS-e (simulação e emissão via Notaas, multi-CNPJ) | ✅ (com flags) | `docs/FISCAL-EMISSAO-FASE-0..1.2.md` |
| Chat clínico "Ester" com evidência PubMed/Perplexity e orçamento por tier | ✅ Premium | `src/lib/clinical-chat/*` |
| B2C Mapa de Saúde: intake, tarefas, diário, dependentes, chat, vitrine | ✅ MVP | `docs/B2C-MAPA-SAUDE-ROADMAP.md` |
| Triagem de relato + alerta ao profissional só em HIGH/CRITICAL | ✅ (banner UI pendente) | `docs/HIERARQUIA-FONTE-E-RED-FLAG.md` |
| App mobile (Expo 54, API v1 estável) | 🟡 Pré-lojas | `docs/MOBILE-PUBLISH-STATUS.yaml` — 46/46 smoke API OK; **P3/P4 nas lojas pendentes** |
| Agente WhatsApp (webhook, idempotência, botões de confirmação) | 🟡 PRs 1–2 de 5 | `docs/ONDA-2-3-WHATSAPP-AFILIADOS.md` |
| Suíte de testes relevante | ✅ | 185+ casos só em triagem/red flag B2C; testes de finanças, agenda e segurança fiscal |

**Tradução para o fundo:** o produto saiu da fase "ideia no Figma". É um MVP avançado, com área clínica, financeira, fiscal e mobile. O risco não está no produto — está na **distribuição**.

### 2.2 Tração real — extraída do painel administrativo / CRM (24/11/2026)

Consulta **read-only** ao banco de produção (Supabase), espelhando a metodologia de `getCrmOverview` em `src/app/actions/crm.ts`. Script reproduzível: `scripts/po-metrics-snapshot.mjs`.

| Métrica | Valor | Leitura de PO |
|---|---|---|
| Contas criadas (profissionais) | **24** | Interesse inicial existe; o gargalo é conversão |
| Contas com assinatura ativa (`accountStatus=ACTIVE`) | **1** | A única é o próprio fundador |
| **MRR estimado** | **R$ 87,90** | 1 × Premium. Receita comercial ≈ R$ 0 |
| ARR estimado | R$ 1.054,80 | — |
| Contas pagantes | **1** | Excluir o fundador da narrativa: **0 pagantes externos** |
| Profissionais parceiros (influencers, Premium gratuito) | **6** | Ativos desde abr/2026; usam o produto sem pagar |
| Contas criadas sem plano (nunca converteram do trial) | **17 (71%)** | Principal métrica de problema: funil quebra no paywall |
| **Evoluções clínicas geradas** | **476** | Uso real e substancial — profundidade de produto comprovada |
| Pacientes cadastrados | **184** | — |
| Consultas na agenda | **478** | Agenda é usada de verdade, não só a evolução |
| Movimentos financeiros | 35 | Financeiro ainda em adoção inicial |
| Perfis B2C (Mapa de Saúde) | **7** | B2C ainda embrionário — não vender como tração |

**Curva de uso (evoluções/mês):**

| Mês | Evoluções | Novas contas | Novos pacientes | Comentário |
|---|---|---|---|---|
| 2026-01 | 34 | 2 | 26 | início (uso do fundador) |
| 2026-02 | 11 | 0 | 6 | — |
| 2026-03 | 0 | 0 | 0 | mês sem uso |
| 2026-04 | 7 | 6 | 4 | entrada dos primeiros parceiros |
| 2026-05 | 10 | 3 | 17 | — |
| 2026-06 | 25 | 6 | 29 | **mês 2 com mais contas novas** |
| 2026-07 | **60** | 2 | **41** | **pico de uso** — melhor mês do produto |
| 2026-08 | 25 | 1 | 25 | estabilização |
| 2026-09 | 32 | 2 | 23 | — |
| 2026-10 | 5 | 1 | 12 | queda forte |
| 2026-11 | 0 | 1 | 1 | mês corrente parcial (até 24/11) |

**Uso por conta (top):** Eduardo Miranda (parceiro) 35 evoluções / 28 pacientes · Bruna Silvestre (parceira) 33/25 · Roberto Guanaes (fundador) 75/38 · Roberto Lima Santos (parceiro) 11/11 · Flávia Figueiredo 10/5 · Maria Eduarda Scaff 9/8 · Jederson Valentim (parceiro) 9/7.

**O que isso significa para a captação — e como falar disso com honestidade:**

1. **A tese está provada no produto, não na receita.** 476 evoluções e 478 consultas em 10 meses mostram que existe dor real resolvida. É um argumento forte — e o único que você pode usar hoje.
2. **Existe um funil quebrado, não um produto quebrado.** 24 cadastros → 1 assinatura. 71% das contas pararam no primeiro passo. Isso é **problema de ativação e de cobrança**, e é exatamente onde a rodada deve atuar.
3. **Ainda não existe prova de willingness-to-pay.** O fundador é o único que paga. Qualquer fundo vai dizer isso — então antecipe: o uso dos 6 parceiros PRO sem custo é o teste de produto grátis; o próximo passo é o teste de preço.
4. **Há 6 profissionais que já usam e poderiam testar monetização hoje.** O caminho mais rápido para MRR real é converter esse grupo em pagantes com desconto de fundador (ex.: 3 meses com 50% off), **antes** da primeira reunião. Mesmo R$ 400–600 de MRR novo muda a conversa de "0" para "temos curva".

> ✅ **Ajuste imediato recomendado:** rodar o teste de conversão com os 6 parceiros e o piloto pago a R$ 49,90–87,90. Em 30 dias você tem um gráfico de MRR inicial, que é o slide que falta no deck.

### 2.3 Validação qualitativa que pode ser transformada em prova

- **Uso real em consultório:** Eduardo Miranda (28 pacientes), Bruna Silvestre (25 pacientes) e Jederson Valentim já geraram dezenas de evoluções — **esses são seus case studies**. Peça 2 depoimentos e o tempo economizado por consulta.
- **Caso operacional documentado:** incidente Bruna (23/06) — job de evolução travado, diagnosticado, reprocessado e corrigido com 4 melhorias de infra. Registrado em `memory/2026-06-19.md`. Evidência de operação sob uso real, não QA sintético.
- **Beta estruturado:** `docs/MOBILE-PUBLISH-STATUS.yaml` prevê ciclo TestFlight Internal + Play Internal com clínicos antes das lojas.

→ **Pendência para o deck:** transformar 3 desses casos em **1 slide de validação** (profissional, especialidade, evoluções/mês, depoimento, tempo economizado).

---

## 3. Estrutura societária e equipe

### 3.1 O que está comprovado

| Item | Situação |
|---|---|
| CNPJ ativo | **Sim** — Guanaes Tecnologia Ltda., CNPJ **64.712.746/0001-00** (declarado na Política de Privacidade como encarregado/DPO) |
| Tipo societário | **Ltda** (denominação "Ltda.") |
| UF da sede | **São Paulo / SP** |
| Natureza da atividade declarada | Tecnologia / tratamento de dados em saúde (operadora LGPD) |
| Marca / IP | Operação sob "Spine Labs" no publisher público e "AI.Evolui" como produto → **[A PREENCHER: quem detém a marca e o código?]** |
| Conta de pagamento | Stripe (checkout recorrente, trial 14 dias) |
| Contratos de tecnologia | Google (Gemini), DeepSeek, Supabase, Vercel, Upstash, Notaas, Gmail SMTP |

### 3.2 Pontos que o fundo vai cobrar (e você deve fechar antes)

1. **Titularidade de IP.** O código está em repositório pessoal (`~/spine_labs/...`), com o publisher como "Spine Labs" e o CNPJ como "Guanaes Tecnologia Ltda.". **Não há cessão de IP evidente.** Para qualquer term sheet, é essencial: (a) confirmar qual PJ é a investida, (b) assinar cessão de código e marca do fundador para a PJ, (c) alinhar nome comercial x razão social na Política de Privacidade.
2. **Contratos com provedores de IA.** O Gemini/DeepSeek processa dados sensíveis fora do Brasil (EUA). A auditoria LGPD (`docs/LGPD-HARNESS-CONFORMIDADE.md`) já aponta: **faltam cláusulas-padrão de transferência internacional e citação do DeepSeek na política.** Isso é um item de **diligência**, não de produto — mas é bloqueante em healthtech.
3. **DPO x sócio.** A Política nomeia a **empresa** como encarregada (art. 41 §1º exige pessoa/canal claro). Fundo pode pedir DPO nomeado ou encarregado formalizado.

### 3.3 Equipe

- **Sócios com dedicação integral: 1.** O projeto tem um único sócio full-time, que concentra produto, engenharia, clínico e go-to-market.
- **Composição atual:** operação altamente concentrada no fundador — commits, admin (`robertoguanaes@gmail.com`), decisões de produto, design e vendas. Há forte uso de agentes de IA no desenvolvimento (`.cursor/skills/*`, `docs/*`), o que é **mérito** (velocidade de execução comprovada por 476 evoluções e um MVP de 5 módulos) e **risco** (bus factor = 1).
- **Leitura do fundo:** com 1 sócio full-time e sede em SP, o slide de time precisa compensar com (a) **advisor clínico** nomeado, (b) **plano claro da primeira contratação** (comercial), (c) **uso dos recursos** que reduz bus factor (1 dev sênior). Esses três itens vão no deck.

### 3.4 Narrativa sugerida

> "O AI.Evolui é operado pela Guanaes Tecnologia Ltda. (SP), com um sócio em dedicação integral desde [data]. Em 10 meses o produto gerou 476 evoluções clínicas e 478 consultas agendadas para 24 profissionais e 184 pacientes — com 6 profissionais usando ativamente. A captação financia a primeira onda de vendas B2B, a conversão dos parceiros em assinantes e a consolidação da governança de dados — não o desenvolvimento do núcleo, que já está pronto."

---

## 4. Meta de captação e materiais

### 4.1 O que já existe como material

| Material | Onde | Uso |
|---|---|---|
| **Pitch deck de investimento (12 slides)** | `divulgacao/pitch-investidor/index.html` + `AI-Evolui-Pitch-Investidor.pdf` | **pronto para usar** — PDF 297×167mm, com os números reais |
| Deck comercial (8 páginas, PDF) | `divulgacao/venda-ai-evolui/AI-Evolui-material-de-venda.pdf` | venda de produto (anexo comercial) |
| Landing pages SEO/GEO | `/profissional`, `/paciente`, `/guias`, `/vitrine` | prova de posicionamento |
| Política de Privacidade e canais LGPD | `/privacidade` | prova de governança |
| Roadmaps técnicos | `docs/` (agenda, fiscal, mobile, WhatsApp, B2C, IA) | anexo de diligência técnica |

**Deck de investimento:** construído em `divulgacao/pitch-investidor/` (12 slides, HTML + PDF). Estrutura: capa · problema · solução · produto pronto · tração com gráfico · mercado · modelo de receita · diferencial · time · validação · rodada · fechamento. O visual segue a identidade do material comercial, mas o conteúdo é de investimento.

**O que ainda falta no deck:** TAM/SAM/SOM com fonte primária (CFM/IBGE), custo de IA por evolução, e 2 depoimentos dos parceiros — os três campos estão marcados no próprio slide.

### 4.2 Uso de recursos — proposta de alocação (ajuste ao seu número)

Para um pre-seed de healthtech B2B2C no Brasil, a alocação que sustenta a tese do produto pronto:

| Frente | % sugerido | Por quê |
|---|---|---|
| **Go-to-market B2B** (1–2 closers + inside sales + marketing de conteúdo clínico) | 40% | O produto existe; o gargalo é distribuição e prova social |
| **Produto & engenharia** (1 dev sênior + 1 full-stack) | 25% | Reduzir bus factor; fechar P3/P4 lojas; WhatsApp Ondas 2–3 |
| **Conformidade & regulação** (jurídico LGPD, cláusulas de transferência, ISO 27001/anpd readiness) | 15% | Vender a clínicas exige contrato de tratamento e segurança formal |
| **Infra/IA e margem** (otimização de custo por evolução, cache, observabilidade) | 10% | Cada real de IA mal otimizado come margem do plano Básico |
| **Reserva / runway** | 10% | Healthtech vende em ciclos longos |

**Metas mensuráveis do uso do recurso (18 meses):** converter os 6 parceiros em pagantes nos primeiros 60 dias → 20 pagantes no mês 3 → 100 no mês 9 → **300–500 contas pagantes / MRR R$ 20–35k no mês 18**; custo de IA/evolução ↓ 30%; app nas duas lojas; WhatsApp liberado para 100% dos Premium.

### 4.3 Cinco perguntas que o fundo vai fazer (prepare respostas ANTES)

1. **"Qual o custo de IA por cliente e a margem bruta por plano?"** → há orçamento por tier e cache, mas o número real ainda não foi instrumentado. Prioridade de 2 semanas.
2. **"Você tem R$ 0 de MRR — por que agora?"** → porque o produto está pronto e a tese de uso está provada (476 evoluções); o que falta é motor de vendas. **Não minimize esse ponto** — o fundo vai voltar nele.
3. **"Por que você vence Feegow/iClinic?"** → IA clínica com harness auditável + continuidade do cuidado do paciente + financeiro/fiscal no mesmo produto, a preço de entrada de R$ 18,90.
4. **"Quem é o dono do código e da marca?"** → fechar cessão (§3.2). É a objeção jurídica mais provável.
5. **"Qual o risco regulatório de a IA errar?"** → a IA nunca assina; revisão humana obrigatória; auditoria zero-LLM; triagem determinística; LGPD como engenharia. **Sua maior vantagem de narração.**

### 4.4 Valuation e meta de captação

**Metodologia atualizada com benchmarks de mercado (nov/2026).** Com MRR de R$ 87,90 não se aplica múltiplo de receita. O mercado brasileiro usa Berkus + Scorecard + Risk Factor para pré-receita; o mercado americano ainda usa o "raise-first" (diluição alvo → post-money).

**Referências coletadas:**

| Fonte | Dado | Implicação |
|---|---|---|
| Baita (guia valuation 2026) | Pré-seed sem faturamento BR: **R$ 3–12 M** (mediana R$ 5–8 M); SaaS B2B Seed R$ 8–35 M | Faixa superior exige time forte ou receita |
| Astella Napkin 2025–2026 | Pre-seed: rodada **R$ 2,5–5 M**, pre-money **R$ 15–35 M**, diluição 10–15%; critério de receita até R$ 1 M | É um benchmark de fundo institucional — não é o nosso mercado hoje |
| Wequity (calculadora BR) | Referência de pré-seed: **R$ 2 M para MVP**, ajustável 0,4×–1,6× | Cenário "só fundador" fica abaixo disso |
| Carta Q2/2026 | SAFE cap mediano post-money **US$ 12,5 M** para cheques de US$ 500k–1M; healthtech US$ 17 M para US$ 1–2,5 M de rodada | Com desconto Brasil de –40 a –60% |
| Adaxit / Carta | Método "raise-first": pre-money = (captação ÷ diluição) − captação | É como um anjo pensa na prática |

**Aplicação ao AI.Evolui (Berkus + Scorecard simplificado):**

| Fator | Peso | Avaliação | Ajuste |
|---|---:|---|---|
| Ideia / problema | 15% | problema real, tese defensável | 1,0× |
| Protótipo / produto | 25% | **produto completo em produção** (476 evoluções) | 1,8× |
| Time | 30% | **1 sócio full-time, sem time sênior** | 0,6× |
| Relações estratégicas | 10% | 6 parceiros clínicos ativos | 1,2× |
| Tração / vendas | 20% | uso sim, receita não | 0,7× |
| **Score ponderado** | | | **≈ 1,04×** |

Base de referência MVP-Brasil (Wequity, R$ 2 M) × score 1,04 → **R$ 2,1 M**. Com o ajuste por ativo técnico (produto de 5 módulos, que reduz o custo de construção do investidor), o intervalo defensável sobe para:

**Pré-money recomendado: R$ 2,0 M – 3,5 M**

| Cenário | Pre-money | Captação | Diluição | Via |
|---|---|---|---|---|
| Mínimo viável (com receita dos parceiros) | R$ 2,0 M | **R$ 400–500 k** | 17–20% | anjo / SAFE |
| **Recomendado** | **R$ 2,5–3,0 M** | **R$ 600–750 k** | 20–23% | SAFE com cap + desconto 15% |
| Se tiver 20–30 pagantes antes da reunião | R$ 3,5–4,5 M | R$ 800 k–1,0 M | 18–22% | pre-seed institucional |

**Leitura honesta:** qualquer número acima de R$ 4 M hoje é indefensável com 0 clientes pagantes externos e 1 sócio. O fundo vai comparar com o Baita (pré-seed R$ 3–12 M) e concluir que o nosso caso está no piso — e o piso exige **prova de receita**. A rodada menor também é mais rápida de fechar e preserva equity para o próximo round, quando houver MRR.

- **Captação recomendada: R$ 600 mil – 750 mil** (runway de 18 meses no cenário base do modelo financeiro: pico de burn R$ 849 k, cobrindo com os R$ 87,90 de MRR atual + aporte).
- **Se quiser cobrir o burn completo:** R$ 1,0 M por 30% (pre-money R$ 2,33 M) — aceitável para anjo, caro para fundo.
- **Instrumento:** SAFE post-money (93% das rodadas pre-seed em 2026 são SAFE, segundo Carta) com cap de R$ 2,5–3,0 M e desconto de 15%.
- **Uso do recurso:** §4.2.
- **Marco de saída do round:** 300–500 contas pagantes, MRR ≥ R$ 25 k, app nas duas lojas, WhatsApp ativo, cláusulas de transferência assinadas.

> ⚠️ **Correção da versão anterior deste dossiê:** a faixa R$ 4,5–6,5 M estava ancorada em custo de reposição técnica e múltiplo de ARR projetado — métodos que investidores de pré-receita não usam. Com 0 pagantes externos, o mercado paga o piso do Scorecard.

---

## 5. Riscos (transparência que gera confiança)

| Risco | Gravidade | Mitigação já no produto | O que ainda falta |
|---|---|---|---|
| Regulatório/LGPD (dados sensíveis, transferência internacional) | Alta | Harness, revisão humana, minimização, retenção de áudio | Cláusulas-padrão, DeepSeek na política, ROPA, DPO nomeado |
| Custo de IA corroendo margem do Básico (R$ 18,90) | Média-alta | Pipeline 2 fases, cache, orçamento por tier | Medir custo real por evolução; talvez reposicionar Básico |
| Concentração de fundador (bus factor) | Alta | Documentação extensa, agentes de IA | Primeira contratação-chave e plano de sucessão |
| **Monetização não iniciada (0 pagantes externos)** | **Alta** | 6 parceiros ativos prontos para conversão | Teste de preço e programa de fundador |
| **Queda de uso em out/nov (5 e 0 evoluções)** | Média-alta | — | Entrevistar os 17 que não converteram; corrigir onboarding |
| Adoção lenta de clínicas (ciclo de venda longo) | Alta | B2B2C, trial 14 dias, preço baixo de entrada | Case studies e programa de indicação |
| Concentração de fornecedor (Google Gemini) | Média | Fallback DeepSeek | Contrato/limites de SLA |
| Exames em bucket público (apontado na auditoria) | Média (segurança) | — | Migrar para bucket privado + signed URLs (já planejado em `docs/PLANO-BUCKET-PRIVADO-EXAMES.md`) |

---

## 6. Checklist final antes de enviar ao fundo

- [ ] Escolher **uma** narrativa de entidade (Spine Labs × Guanaes Tecnologia Ltda.) e corrigir Política e publisher.
- [ ] Cessão de IP (código, marca, domínio) para a PJ investida.
- [x] Extrair do CRM/produção: 24 contas, 476 evoluções, 478 consultas, 184 pacientes, MRR R$ 87,90 (feito em 24/11 — `scripts/po-metrics-snapshot.mjs`).
- [ ] **Rodar teste de conversão com os 6 parceiros** antes da primeira reunião (3 meses a 50% off).
- [ ] Fechar custo de IA por evolução/mês e margem bruta por plano.
- [x] Deck de 12 slides em `divulgacao/pitch-investidor/` (HTML + PDF).
- [ ] Preencher TAM/SAM/SOM com fonte no slide 06 e depoimentos no slide 10.
- [ ] Anexar: Política de Privacidade, roadmap técnico, LGPD harness, 2–3 depoimentos dos parceiros.
- [ ] Preparar respostas das 5 perguntas do §4.3.
- [ ] Nomear DPO/encarregado formal e cláusulas de transferência internacional.

---

### Anexo A — Referências no repositório

- Produto e posicionamento: `public/llms.txt`, `src/lib/seo/*`, `divulgacao/venda-ai-evolui/index.html`
- Preços e limites: `src/lib/plan-pricing-display.ts`, `src/lib/plan-limits.ts`, `src/lib/plan-tier.ts`
- IA e custo: `docs/AI-ORCHESTRATOR-TOKEN-ECONOMY.md`, `src/lib/evolution-llm-fallback.ts`, `src/lib/ai-usage.ts`
- Triagem clínica: `docs/HIERARQUIA-FONTE-E-RED-FLAG.md`, `src/lib/clinical-chat/*`
- LGPD: `docs/LGPD-HARNESS-CONFORMIDADE.md`, `src/app/(auth)/privacidade/page.tsx`
- B2C: `docs/B2C-MAPA-SAUDE-ROADMAP.md`, `docs/PLANO-ADEQUACAO-CUIDADO-FAMILIAR.md`
- Expansão: `docs/ONDA-2-3-WHATSAPP-AFILIADOS.md`, `docs/MOBILE-PUBLISH-STATUS.yaml`
- Operação/CRM: `docs/CRM.md`, `src/app/admin/crm/page.tsx`
