# BRIEFING DE PROSPECÇÃO — AI.Evolui (para execução por agente)

> **Documento de tarefa.** Este arquivo é um briefing operacional para um agente (ou pessoa) executar a prospecção de fundos de venture capital para a AI.Evolui. Leia-o inteiro antes de começar. Não invente dados: tudo o que pode ser afirmado sobre a empresa está em `PO-CAPITAL-VENTURES-BRIEFING.md` e `modelo-financeiro.md`, que acompanham este arquivo na mesma pasta.
>
> **Gerado em:** 24/11/2026 · **Responsável pela aprovação:** Roberto Guanaes (fundador) · **Contato:** contato@aievolui.com.br

---

## 1. Objetivo da tarefa

Produzir uma **lista priorizada de 30 a 50 investidores** compatíveis com o estágio e o setor da AI.Evolui, **verificar cada um contra os critérios de exclusão** (§5), e **redigir e-mails de abordagem personalizados** (§6) prontos para revisão do fundador. Não enviar nada sem aprovação expressa.

## 2. Empresa, em uma página

| Item | Valor |
|---|---|
| Marca | **AI.Evolui** (produto) · **Guanaes Tecnologia Ltda.** (CNPJ 64.712.746/0001-00) |
| Sede | São Paulo / SP, Brasil |
| Setor | HealthTech · SaaS clínico (B2B) + Mapa de Saúde do paciente (B2C) |
| Produto | Copiloto de saúde: grava a consulta, gera a evolução clínica com revisão humana, agenda, financeiro, NFS-e, documentos; e conecta o paciente num mapa de saúde com triagem de sinais de alarme |
| Estágio de produto | **MVP completo em produção** (web + PWA + app Expo + WhatsApp em construção) |
| Estágio comercial | **Pré-receita** — 24 contas criadas, 476 evoluções, 478 consultas, 184 pacientes, 6 profissionais ativos, **0 pagantes externos** |
| MRR atual | R$ 87,90 (única assinatura: o fundador) |
| Equipe | **1 sócio em dedicação integral** (Roberto Guanaes) |
| Rodada | **R$ 600–750 mil** · pre-money **R$ 2,0–3,5 M** · SAFE post-money com cap R$ 2,5–3,0 M e desconto 15% |
| Uso dos recursos | 40% GTM B2B · 25% produto/engenharia · 15% conformidade · 10% infra/IA · 10% reserva |
| Marco de saída do round | 300–500 contas pagantes · MRR ≥ R$ 25 k · app nas duas lojas · WhatsApp ativo |

**Narrativa central (usar sempre):** "o produto está pronto e com uso real comprovado; a rodada existe para transformar uso em receita — não para construir produto."

---

## 3. Documentos de apoio (na mesma pasta)

| Arquivo | Para que serve na prospecção |
|---|---|
| `AI-Evolui-Pitch-Investidor.pdf` | deck de 12 slides — é o anexo do primeiro e-mail |
| `PO-CAPITAL-VENTURES-BRIEFING.md` | dossiê completo: produto, tração, valuation, riscos, checklist de diligência |
| `modelo-financeiro.md` | margem por plano, custo de IA, cenários de 18 meses — anexar no segundo e-mail |
| `financial-model.mjs` | script que gera o modelo; alterar premissas e regerar |
| `po-metrics-snapshot.mjs` | script read-only que puxa as métricas reais do banco (rodar mensalmente) |
| `index.html` | fonte editável do deck |

---

## 4. Perfil de investidor-alvo (tese de match)

**Prioridade 1 — Fundos/anjo de healthtech Brasil com cheque de R$ 250–800 k:**
- Investem pré-seed/seed em HealthTech, SaaS vertical, ou saúde digital.
- Gestoras de porte pequeno-médio (fund size até R$ 100 M) com tese regional ou setorial.
- Anjos-operadores da saúde (médicos, gestores de clínica, executivos de healthtech) com ticket individual de R$ 50–150 k e capacidade de abrir portas para clínicas.
- Family offices de saúde em SP.

**Prioridade 2 — Fundos de SaaS B2B Brasil de early stage:**
- Aceitam pre-revenue se houver produto + uso.
- Cheque de R$ 300–1,0 M.
- Perfil value / founder-led growth.

**Prioridade 3 — Aceleradoras/corporate com cheque e rede clínica:**
- Programas de saúde digital de operadoras, hospitais e farmacêuticas.
- Aceleradoras verticais com histórico em empresas de prontuário/documentação clínica.

**Prioridade 4 — VCs de IA aplicada (AI-native):**
- Fundos com tese de "IA aplicada a setores regulados".
- Cheque compatível com pre-revenue.

**Não priorizar:** fundos de growth, fundos sediados fora do Brasil (a não ser que tenham tese LatAm e cheque de pre-seed), fundos que exigem ARR mínimo ≥ R$ 1 M.

---

## 5. Critérios de qualificação e exclusão (checklist obrigatório por fundo)

Para cada fundo, preencher a ficha (§7) com evidência (link da fonte). **Descartar** se:

- [ ] Cheque mínimo > R$ 1,5 M (não cabe na rodada) ou cheque máximo < R$ 200 k.
- [ ] Tese explicitamente exclui healthtech/saúde ou pre-revenue.
- [ ] Estágio mínimo declarado exige ARR > R$ 500 k.
- [ ] Fundo investe apenas fora do Brasil (sem estrutura para companies brasileiras).
- [ ] Histórico de termos abusivos documentados publicamente (liquidation preference > 2x, full ratchet).
- [ ] Gestor com conflito direto (participação em concorrente direto — Feegow, iClinic, Ninsaúde, Amplimed).

**Sinalizar como "match alto"** se pelo menos 3 destes forem verdadeiros:
- portfólio tem 2+ healthtechs brasileiras;
- já investiu em SaaS pré-receita;
- tese pública cita "IA aplicada à saúde" ou "documentação clínica";
- gestor é médico ou tem formação em saúde;
- cheque típico entre R$ 300–800 k;
- presença em SP.

---

## 6. Estratégia de abordagem e cadência

**Regra de ouro:** um e-mail, curto, com o deck em anexo, e uma pergunta objetiva. Nada de texto longo na primeira mensagem.

**Cadência (10 dias úteis):**

| Dia | Ação | Canal |
|---|---|---|
| D0 | E-mail de abordagem (template §6.1) | e-mail do sócio/analista |
| D3 | LinkedIn connect + mensagem curta de 2 linhas | LinkedIn |
| D7 | Follow-up por e-mail (template §6.2) com 1 dado novo | e-mail |
| D10 | Último toque: convite para 20 min + link de agenda | e-mail |

**Canal preferencial:** e-mail direto do sócio (não formulário do site). Se o fundo tiver formulário de pitch, preencher **depois** do e-mail.

**Metas de prospecção:**
- 40 fundos qualificados e verificados.
- 40 e-mails enviados (D0), no máximo 10 por dia para não parecer spam.
- Meta de resposta: 30% (12 conversas).
- Meta de reunião: 8–10 calls de 20–30 min.
- Meta de term sheet: 1–2.

---

## 7. Ficha por fundo (preencher uma por investidor)

```
FUNDO / INVESTIDOR:
Site / LinkedIn:
Gestor responsável (nome + e-mail + LinkedIn):
Localização:
Cheque típico (R$):
Estágio de entrada:
Tese declarada (1 frase, com link):
Portfólio em saúde (listar 2-3):
Já investiu pré-receita? (sim/não + evidência):
Conflito com concorrente? (sim/não):
Critérios de exclusão acionados (§5): nenhum / [listar]
SCORE DE MATCH: alto / médio / baixo
Prioridade de contato: 1 / 2 / 3
Status: não contatado / e-mail D0 / follow-up D3 / follow-up D7 / último toque D10 / respondeu / call agendada / descartado
Observações:
```

---

## 8. E-mails de abordagem (templates prontos)

> Personalizar sempre o trecho entre `[colchetes]`. Nunca enviar o mesmo texto para dois fundos.

### 6.1 — E-mail de abordagem (D0)

**Assunto:** `AI.Evolui — IA que documenta a consulta e conecta consultório ao paciente (captação R$ 600–750 k)`

```
Olá [Nome],

Vi que a [Fundo] investe em [tese específica — ex.: healthtechs em estágio inicial / SaaS pré-receita no Brasil]. Por isso te escrevo.

Sou Roberto Guanaes, fundador da AI.Evolui (Guanaes Tecnologia Ltda., São Paulo). Construímos um copiloto de saúde que:
- grava a consulta e gera a evolução clínica estruturada, com revisão humana obrigatória (a IA nunca assina);
- conecta o paciente a um Mapa de Saúde com triagem determinística de sinais de alarme.

O produto está em produção e com uso real: 476 evoluções clínicas, 478 consultas agendadas e 184 pacientes de 24 profissionais. Ainda somos pré-receita — e é exatamente por isso que estamos abrindo a rodada: queremos transformar uso em receita.

Buscamos R$ 600–750 mil via SAFE (pre-money R$ 2,5–3,0 M) para um motor de vendas B2B e a consolidação da governança LGPD.

Anexo o deck de 12 slides. Faz sentido uma conversa de 20 minutos esta semana ou na próxima?

Abraço,
Roberto Guanaes
Fundador — AI.Evolui
contato@aievolui.com.br · www.aievolui.com.br
```

**Regras:**
- Máximo 180 palavras no corpo (sem contar assinatura).
- Anexar o PDF do deck: `AI-Evolui-Pitch-Investidor.pdf`.
- Não anexar o modelo financeiro no D0 (deixar para o segundo e-mail ou para a reunião).

### 6.2 — Follow-up (D7)

**Assunto:** `Re: AI.Evolui — um número que pode mudar a conversa`

```
Oi [Nome],

Retomando o e-mail abaixo. Um dado que talvez ajude a calibrar o interesse:

nossos 6 profissionais ativos geraram 476 evoluções clínicas em 10 meses, com pico de 60 num único mês — sem nenhum investimento em marketing. O gargalo não é o produto; é a máquina de vendas.

Se não for o momento para a [Fundo], fico grato se puder indicar alguém do seu network que invista em healthtech pré-receita.

Abraço,
Roberto
```

### 6.3 — Mensagem de LinkedIn (D3, máx. 300 caracteres)

```
Oi [Nome], tudo bem? Sou fundador da AI.Evolui — IA que documenta consultas e conecta o consultório ao paciente. 476 evoluções geradas, pré-receita, captando R$ 600–750k. Posso te mandar o deck de 12 slides? Abs, Roberto
```

### 6.4 — Último toque (D10)

```
Oi [Nome], último toque meu por aqui. Se o tema não fizer sentido agora, sem problema — deixo o deck à disposição e fico à disposição para retomar no próximo semestre. Obrigado pelo tempo. Roberto
```

---

## 9. Perguntas que o fundo fará — respostas aprovadas

Estas respostas estão alinhadas ao dossiê. **Nunca improvisar números.**

| Pergunta | Resposta aprovada |
|---|---|
| "Qual o MRR?" | "R$ 87,90 — uma assinatura, a minha. Somos pré-receita por decisão: priorizamos produto antes de cobrar. O primeiro teste de preço está rodando agora com 6 profissionais ativos." |
| "Por que tão cedo?" | "Porque o produto está pronto e a tese de uso está provada. O que falta é motor de vendas — e é exatamente isso que a rodada financia." |
| "Qual a margem?" | "73% de margem bruta no cenário base. O custo de IA é ~R$ 0,05 por evolução e ~R$ 0,04 por mensagem B2C." |
| "Qual o burn até o breakeven?" | "R$ 849 k no cenário base de 18 meses, com time comercial de R$ 32 k/mês. A rodada de R$ 600–750 k cobre o piso; R$ 1,0 M cobre o burn completo." |
| "E se a IA errar?" | "A IA nunca assina. Toda evolução passa por revisão humana obrigatória, auditoria determinística zero-LLM e triagem com Red Flag Detector determinístico. É a arquitetura de IA clínica auditável — nosso maior diferencial." |
| "Quem é o dono do código?" | "Guanaes Tecnologia Ltda. A cessão formal do código e da marca para a PJ está em andamento e é pré-requisito da rodada." |
| "Por que você sozinho?" | "Bus factor de 1 é o risco principal e está explícito no deck. O primeiro uso do recurso é um dev sênior + um commercial lead." |
| "Valuation?" | "Pre-money de R$ 2,5–3,0 M, ancorado em Scorecard e no benchmark de pré-seed brasileiro 2026 (R$ 3–12 M, piso exigindo receita)." |

---

## 10. Lista inicial de alvos (para o agente validar e expandir)

> **Validar cada nome** contra site, LinkedIn e portfólio antes de contatar. A lista abaixo é um ponto de partida de segmentos; **não é uma lista verificada** e alguns podem não investir em saúde.

| Segmento | Como encontrar | Quantos |
|---|---|---|
| Gestoras brasileiras com tese healthtech | Portfólio público com 2+ empresas de saúde | 10–12 |
| Fundos de SaaS/software pré-seed no Brasil | Cheque R$ 300–800 k, tese founder-led | 8–10 |
| Anjos-operadores de saúde (médicos, gestores de clínica) | LinkedIn: "anjo" + "healthtech" + SP | 8–10 |
| Family offices de saúde em SP | Associações de family office, lista de anjo | 4–5 |
| Aceleradoras/corporate de saúde digital | Programas de operadoras/hospitais | 4–5 |
| Fundos de IA aplicada (AI-native) | Tese "IA em setores regulados" | 4–5 |

**Como descobrir cheque e tese:** site do fundo → portfolio → página "como investimos" → LinkedIn do sócio → Crunchbase/Dealroom (quando acessível) → entrevistas e podcasts do gestor.

---

## 11. O que NÃO fazer

- **Não** enviar e-mail sem o deck anexado.
- **Não** afirmar números de mercado (TAM/SAM/SOM) sem fonte — o deck ainda tem esse campo pendente.
- **Não** prometer valuation fechado nem condições comerciais em nome do fundador.
- **Não** compartilhar dados de pacientes; as métricas agregadas (§2) são o limite.
- **Não** contatar os mesmos fundos no mesmo dia com textos diferentes.
- **Não** usar os dados pessoais dos profissionais parceiros sem consentimento em materiais externos.
- **Não** dizer que há receita. A frase correta é "pré-receita com uso comprovado".

---

## 12. Entregáveis esperados do agente

1. **Planilha de prospecção** (CSV) com a ficha do §7 preenchida para 40 fundos, ordenada por score de match e prioridade.
2. **Arquivo de e-mails personalizados** (um por fundo, D0), em texto puro, com o assunto e o corpo prontos para revisão.
3. **Relatório de verificação:** quais fundos foram descartados e por qual critério do §5.
4. **Calendário de cadência** com datas D0/D3/D7/D10 por fundo.

**Formato de saída:** CSV para a planilha + Markdown para os e-mails. Entregar tudo em uma pasta `prospeccao/` que acompanhe este briefing.

---

## 13. Aprovação

Antes de qualquer envio, o fundador revisa:
- [ ] Lista de fundos e score de match
- [ ] Texto dos e-mails (D0 e follow-ups)
- [ ] Deck atualizado (PDF vigente)
- [ ] Respostas do §9

**Contato para dúvidas:** Roberto Guanaes — contato@aievolui.com.br
