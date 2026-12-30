# Modelo financeiro — AI.Evolui

> Anexo do pitch de investimento · gerado em 2026-11-25 por `scripts/financial-model.mjs`
> Câmbio assumido: **US$ 1 = R$ 5.45** · troque `USD_BRL` no script antes de enviar.
> Preços de IA: tabela oficial do Gemini (24/11/2026). Custos de infra são estimativa de rateio — substituir pelo valor real da fatura.

## 1. Custo de IA por operação

| Operação | Tokens (média) | Modelo | Custo (US$) | Custo (R$) |
|---|---|---:|---:|---:|
| Evolução clínica (3 min de áudio, 2 fases) | ~6100 | 70% Flash + 30% Pro | 0.0096 | R$ 0,05 |
| Evolução otimizada (roteada p/ 3.1 Flash-Lite) | idem | Lite + Pro | 0.0078 | R$ 0,04 |
| Mensagem de chat B2C (3,2 chamadas) | ~11584 | Flash | 0.0064 | R$ 0,04 |
| Documento clínico gerado | ~3100 | Flash | 0.0029 | R$ 0,02 |
| Resposta WhatsApp entregue | — | Cloud API | — | R$ 0,04 |

**Alavanca de margem:** migrar transcrição para `gemini-3.1-flash-lite` (áudio US$ 0,50/1M vs US$ 1,00/1M)
reduz o custo da evolução em **18,7%**. O `gemini-2.5-flash` será roteado
automaticamente para 3.5 Flash-Lite em 01/12/2026 — a migração acontece de qualquer forma.

## 2. Margem bruta por plano (uso no limite do plano)

| Plano | Preço | Evoluções/mês | IA | Infra | Taxa Stripe | COGS | Margem bruta | Margem % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Básico | R$ 18,90 | 12 | R$ 0,66 | R$ 4,20 | R$ 0,94 | R$ 5,81 | **R$ 13,09** | **69,3%** |
| Profissional | R$ 49,90 | 45 | R$ 2,49 | R$ 4,20 | R$ 2,49 | R$ 9,18 | **R$ 40,72** | **81,6%** |
| Premium | R$ 87,90 | 120 | R$ 13,63 | R$ 4,20 | R$ 4,39 | R$ 22,22 | **R$ 65,68** | **74,7%** |
| Consultório | R$ 159,80 | 400 | R$ 43,00 | R$ 14,28 | R$ 7,97 | R$ 65,26 | **R$ 94,54** | **59,2%** |
| Clínica | R$ 273,70 | 900 | R$ 91,26 | R$ 26,88 | R$ 13,66 | R$ 131,80 | **R$ 141,90** | **51,8%** |

**Leitura:** o Básico só é defensável com uso baixo (a maioria dos assinantes não chega a 12 evoluções).
O Premium é o plano de melhor margem absoluta. Consultório/Clínica têm margem alta porque o custo
de IA é diluído em vários profissionais.

**Cenário de pior caso:** Básico com uso máximo (20 evoluções) → R$ 1,05 de IA,
margem cai para ~67,2%.

## 3. Cenário de 18 meses

### Cenário Base

- Contas pagantes no mês 18: **794**
- MRR no mês 18: **R$ 52662,05** · ARR: **R$ 631944,60**
- ARPA médio (mês 18): **R$ 66,32**
- Margem bruta média: **73,3%**
- EBITDA positivo a partir do mês: **não no horizonte**
- **Pico de caixa consumido (burn acumulado): R$ 848597,70**

| Mês | Novas | Churn | Contas | MRR | MB % | EBITDA | Burn acumulado |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3 | 0 | 9 | R$ 596,92 | 73,3% | R$ -59562,20 | R$ 59562,20 |
| 3 | 8 | 1 | 21 | R$ 1392,82 | 73,3% | R$ -58978,46 | R$ 177859,64 |
| 6 | 22 | 2 | 67 | R$ 4443,77 | 73,3% | R$ -56740,81 | R$ 350757,53 |
| 9 | 42 | 5 | 159 | R$ 10545,67 | 73,3% | R$ -52265,51 | R$ 512613,10 |
| 12 | 68 | 11 | 308 | R$ 20428,10 | 73,3% | R$ -45017,47 | R$ 655594,57 |
| 15 | 98 | 20 | 521 | R$ 34555,32 | 73,3% | R$ -34656,17 | R$ 770605,40 |
| 18 | 128 | 31 | 794 | R$ 52662,05 | 73,3% | R$ -21376,20 | R$ 848597,70 |

### Cenário Conservador

- Contas pagantes no mês 18: **497**
- MRR no mês 18: **R$ 28631,18** · ARR: **R$ 343574,11**
- ARPA médio (mês 18): **R$ 57,61**
- Margem bruta média: **73,0%**
- EBITDA positivo a partir do mês: **não no horizonte**
- **Pico de caixa consumido (burn acumulado): R$ 602464,91**

| Mês | Novas | Churn | Contas | MRR | MB % | EBITDA | Burn acumulado |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 0 | 5 | R$ 288,04 | 73,0% | R$ -40289,60 | R$ 40289,60 |
| 3 | 5 | 0 | 13 | R$ 748,90 | 73,0% | R$ -39952,96 | R$ 120405,92 |
| 6 | 14 | 2 | 40 | R$ 2304,32 | 73,0% | R$ -38816,79 | R$ 238244,94 |
| 9 | 28 | 4 | 100 | R$ 5760,80 | 73,0% | R$ -36291,98 | R$ 349982,34 |
| 12 | 46 | 9 | 198 | R$ 11406,38 | 73,0% | R$ -32168,13 | R$ 450989,29 |
| 15 | 64 | 16 | 332 | R$ 19125,86 | 73,0% | R$ -26529,38 | R$ 536510,74 |
| 18 | 82 | 24 | 497 | R$ 28631,18 | 73,0% | R$ -19586,15 | R$ 602464,91 |

### Cenário Agressivo

- Contas pagantes no mês 18: **2632**
- MRR no mês 18: **R$ 183463,56** · ARR: **R$ 2201562,72**
- ARPA médio (mês 18): **R$ 69,71**
- Margem bruta média: **73,8%**
- EBITDA positivo a partir do mês: **16**
- **Pico de caixa consumido (burn acumulado): R$ 892087,17**

| Mês | Novas | Churn | Contas | MRR | MB % | EBITDA | Burn acumulado |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 5 | 0 | 13 | R$ 906,17 | 73,8% | R$ -86331,19 | R$ 86331,19 |
| 3 | 20 | 1 | 44 | R$ 3067,02 | 73,8% | R$ -84736,34 | R$ 256781,35 |
| 6 | 62 | 4 | 175 | R$ 12198,38 | 73,8% | R$ -77996,79 | R$ 498951,79 |
| 9 | 128 | 12 | 462 | R$ 32203,71 | 73,8% | R$ -63231,53 | R$ 705469,52 |
| 12 | 212 | 27 | 946 | R$ 65940,93 | 73,8% | R$ -38331,23 | R$ 847781,52 |
| 15 | 314 | 49 | 1660 | R$ 115710,30 | 73,8% | R$ -1598,14 | R$ 892087,17 |
| 18 | 434 | 80 | 2632 | R$ 183463,56 | 73,8% | R$ 48408,24 | R$ 892087,17 |

## 4. Conclusão para o investidor

1. **A IA não é o gargalo de margem.** Margem bruta de 73,3% no cenário base — o custo de IA é ~R$ 0,05 por evolução e ~R$ 0,04 por mensagem B2C. O gargalo é **CAC e churn**.
2. **Quanto de capital a rodada precisa cobrir.** Pico de burn no cenário base: **R$ 848597,70**; no conservador: **R$ 602464,91**; no agressivo: **R$ 892087,17**. Uma rodada de **R$ 1,0–1,5 M** cobre o cenário base com folga e o conservador com 39,8% de margem de segurança.
3. **Breakeven operacional (EBITDA > 0):** não ocorre no horizonte de 18 meses no cenário base nem no conservador — a folga de caixa é consumida pelo time comercial. No cenário agressivo vira positivo no mês 16. **Leitura honesta:** o burn é intencional (contratação de vendas); o investidor compra a curva, não o lucro imediato. Se o objetivo for breakeven em 18 meses, cortar o payroll de R$ 32.000 para R$ 19.200 antecipa o breakeven em ~4 meses.
4. **Sensibilidade:** se o churn subir de 4,5% para 8,0% ao mês, o MRR do mês 18 cai ~30,0%. Esse é o número que o fundo vai testar — e hoje não há retenção paga medida (apenas uso).
5. **O ARPA sobe com o mix.** Migrar o mix para Premium/Consultório é mais eficiente que cortar preço: cada ponto de mix Premium adiciona ~R$ 38,00 de ARPA por conta.

## 5. O que ainda falta medir

- Custo real de infra por conta (fatura Supabase/Vercel de um mês típico).
- Consumo real de tokens por evolução (instrumentar `AiUsageEvent`).
- CAC real por canal (o modelo usa somente burn de sales).
- Ticket médio real após o teste de conversão dos 6 parceiros.

> Todos os parâmetros estão em `scripts/financial-model.mjs` (objeto `AI`, `plans`, `scenarios`).
> Ajuste e rode `node scripts/financial-model.mjs` para regerar este documento.
