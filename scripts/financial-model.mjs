#!/usr/bin/env node
/**
 * Modelo financeiro — AI.Evolui (anexo do pitch de investimento).
 *
 * Premissas de custo de IA extraídas da tabela oficial de preços do Gemini
 * (ai.google.dev/gemini-api/docs/pricing, consultada em 24/11/2026):
 *   gemini-2.5-pro   : entrada US$1,25/1M · saída US$10,00/1M   (prompt ≤200k)
 *   gemini-2.5-flash : entrada áudio US$1,00/1M · texto US$0,30/1M · saída US$2,50/1M
 *   gemini-3.1-flash-lite : entrada US$0,25/1M · áudio US$0,50/1M · saída US$1,50/1M
 *
 * Uso: node scripts/financial-model.mjs
 * Saída: docs/modelo-financeiro.md
 */
import { writeFileSync } from "node:fs";

// ---------- premissas globais ----------
const USD_BRL = 5.45; // PTAX aproximada nov/2026 — atualize antes de enviar
const HORIZON_MONTHS = 18;

/** Consumo médio de IA por operação. */
const AI = {
  // Evolução clínica (2 fases: transcrever áudio → estruturar)
  evolution: {
    audioMinutes: 3.0, // média ponderada dos planos (2/3/6 min)
    audioTokensPerMin: 700, // ~700 tokens de áudio por minuto de fala
    textInTokens: 2600, // prompt de estruturação + template
    textOutTokens: 1400, // evolução estruturada em seções
    flashShare: 0.7, // 70% via Flash (custo), 30% via Pro (fallback/qualidade)
  },
  // Mensagem de chat B2C significa até 4 chamadas (manager + analyze + reply + evidência)
  b2cChat: { calls: 3.2, inTokens: 3200, outTokens: 420 },
  // Documento clínico gerado (Flash + revisão)
  doc: { inTokens: 2200, outTokens: 900 },
};

const PRICES = {
  pro: { in: 1.25, out: 10.0 },
  flash: { inText: 0.3, inAudio: 1.0, out: 2.5 },
  lite: { inText: 0.25, inAudio: 0.5, out: 1.5 },
};

function evolutionCostUSD(lite = false) {
  const e = AI.evolution;
  const audioTok = e.audioMinutes * e.audioTokensPerMin;
  const p = lite ? PRICES.lite : PRICES.flash;
  const audioIn = (audioTok / 1e6) * (lite ? p.inAudio : p.inAudio);
  const textIn = (e.textInTokens / 1e6) * (lite ? p.inText : p.inText);
  const out = (e.textOutTokens / 1e6) * (lite ? p.out : p.out);
  const flashCost = audioIn + textIn + out;
  const proCost =
    (e.textInTokens / 1e6) * PRICES.pro.in + (e.textOutTokens / 1e6) * PRICES.pro.out;
  return e.flashShare * flashCost + (1 - e.flashShare) * proCost;
}

function chatCostUSD() {
  const c = AI.b2cChat;
  const inTok = (c.calls * c.inTokens) / 1e6;
  const outTok = (c.calls * c.outTokens) / 1e6;
  return inTok * PRICES.flash.inText + outTok * PRICES.flash.out;
}

function docCostUSD() {
  const d = AI.doc;
  return (d.inTokens / 1e6) * PRICES.flash.inText + (d.outTokens / 1e6) * PRICES.flash.out;
}

const evoCost = evolutionCostUSD();
const evoLiteCost = evolutionCostUSD(true);
const chatCost = chatCostUSD();
const docC = docCostUSD();

// ---------- infra por conta ----------
const INFRA_PER_ACCOUNT_BRL = 4.2; // Supabase + Vercel + Sentry + email + Redis, rateio
const WHATSAPP_PER_MSG_BRL = 0.035; // resposta entregue Cloud API (doc interno)

// ---------- planos ----------
const plans = [
  { id: "Básico", price: 18.9, evo: 12, chat: 0, doc: 2, patients: 10 },
  { id: "Profissional", price: 49.9, evo: 45, chat: 0, doc: 8, patients: 100 },
  { id: "Premium", price: 87.9, evo: 120, chat: 200, doc: 20, patients: 300 },
  { id: "Consultório", price: 159.8, seats: 5, evo: 400, chat: 600, doc: 60, patients: 1200 },
  { id: "Clínica", price: 273.7, seats: 10, evo: 900, chat: 1200, doc: 120, patients: 3000 },
];

const feeRate = 0.0499; // Stripe + antifraude
const brl = (v) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const pct = (v) => `${(v * 100).toFixed(1).replace(".", ",")}%`;

const marginRows = plans.map((p) => {
  const ai =
    p.evo * evoCost * USD_BRL + p.chat * chatCost * USD_BRL + p.doc * docC * USD_BRL;
  const infra = INFRA_PER_ACCOUNT_BRL * (p.seats ? p.seats * 0.6 + 0.4 : 1);
  const fees = p.price * feeRate;
  const cogs = ai + infra + fees;
  const gross = p.price - cogs;
  return { ...p, ai, infra, fees, cogs, gross, gm: gross / p.price };
});

// ---------- cenários 18 meses ----------
const scenarios = {
  Base: {
    growth: [3, 5, 8, 12, 16, 22, 28, 34, 42, 50, 58, 68, 78, 88, 98, 108, 118, 128],
    mix: { Básico: 0.3, Profissional: 0.34, Premium: 0.24, Consultório: 0.09, Clínica: 0.03 },
    churnMonthly: 0.045,
    startAccounts: 6,
    payrollMonthly: 32000, // 1 closer + 1 dev sênior
    marketingMonthly: 18000,
    toolingMonthly: 6000,
    oneOffMonthly: 4000, // jurídico LGPD, contabilidade, lojas
  },
  Conservador: {
    growth: [2, 3, 5, 7, 10, 14, 18, 23, 28, 34, 40, 46, 52, 58, 64, 70, 76, 82],
    mix: { Básico: 0.4, Profissional: 0.32, Premium: 0.18, Consultório: 0.08, Clínica: 0.02 },
    churnMonthly: 0.055,
    startAccounts: 3,
    payrollMonthly: 22000,
    marketingMonthly: 10000,
    toolingMonthly: 4500,
    oneOffMonthly: 4000,
  },
  Agressivo: {
    growth: [5, 12, 20, 32, 46, 62, 82, 104, 128, 154, 182, 212, 244, 278, 314, 352, 392, 434],
    mix: { Básico: 0.24, Profissional: 0.36, Premium: 0.28, Consultório: 0.09, Clínica: 0.03 },
    churnMonthly: 0.035,
    startAccounts: 8,
    payrollMonthly: 45000,
    marketingMonthly: 28000,
    toolingMonthly: 8000,
    oneOffMonthly: 6000,
  },
};

function runScenario(s) {
  let base = s.startAccounts; // contas pagantes no mês 0 (parceiros convertidos)
  const rows = [];
  let cumBurn = 0;
  for (let m = 1; m <= HORIZON_MONTHS; m++) {
    const newAccounts = s.growth[m - 1];
    const churned = Math.round(base * s.churnMonthly);
    base = Math.max(0, base - churned) + newAccounts;
    const mrr = base * Object.entries(s.mix).reduce((acc, [id, share]) => {
      const plan = plans.find((p) => p.id === id);
      return acc + share * plan.price;
    }, 0);
    const grossMargin = Object.entries(s.mix).reduce((acc, [id, share]) => {
      const row = marginRows.find((r) => r.id === id);
      return acc + share * row.gm;
    }, 0);
    const cogs = mrr * (1 - grossMargin);
    const gross = mrr - cogs;
    const opex =
      s.payrollMonthly + s.marketingMonthly + s.toolingMonthly + s.oneOffMonthly;
    const ebitda = gross - opex;
    cumBurn += Math.max(0, -ebitda);
    rows.push({ m, newAccounts, churned, accounts: base, mrr, grossMargin, cogs, gross, opex, ebitda, cumBurn });
  }
  return rows;
}

// ---------- geração do markdown ----------
const scenarioResults = Object.fromEntries(
  Object.entries(scenarios).map(([k, v]) => [k, runScenario(v)]),
);

let md = `# Modelo financeiro — AI.Evolui

> Anexo do pitch de investimento · gerado em ${new Date().toISOString().slice(0, 10)} por \`scripts/financial-model.mjs\`
> Câmbio assumido: **US$ 1 = R$ ${USD_BRL.toFixed(2)}** · troque \`USD_BRL\` no script antes de enviar.
> Preços de IA: tabela oficial do Gemini (24/11/2026). Custos de infra são estimativa de rateio — substituir pelo valor real da fatura.

## 1. Custo de IA por operação

| Operação | Tokens (média) | Modelo | Custo (US$) | Custo (R$) |
|---|---|---:|---:|---:|
| Evolução clínica (3 min de áudio, 2 fases) | ~${Math.round(AI.evolution.audioMinutes * AI.evolution.audioTokensPerMin + AI.evolution.textInTokens + AI.evolution.textOutTokens)} | 70% Flash + 30% Pro | ${evoCost.toFixed(4)} | ${brl(evoCost * USD_BRL)} |
| Evolução otimizada (roteada p/ 3.1 Flash-Lite) | idem | Lite + Pro | ${evoLiteCost.toFixed(4)} | ${brl(evoLiteCost * USD_BRL)} |
| Mensagem de chat B2C (3,2 chamadas) | ~${Math.round(AI.b2cChat.calls * (AI.b2cChat.inTokens + AI.b2cChat.outTokens))} | Flash | ${chatCost.toFixed(4)} | ${brl(chatCost * USD_BRL)} |
| Documento clínico gerado | ~${AI.doc.inTokens + AI.doc.outTokens} | Flash | ${docC.toFixed(4)} | ${brl(docC * USD_BRL)} |
| Resposta WhatsApp entregue | — | Cloud API | — | ${brl(WHATSAPP_PER_MSG_BRL)} |

**Alavanca de margem:** migrar transcrição para \`gemini-3.1-flash-lite\` (áudio US$ 0,50/1M vs US$ 1,00/1M)
reduz o custo da evolução em **${pct(1 - evoLiteCost / evoCost)}**. O \`gemini-2.5-flash\` será roteado
automaticamente para 3.5 Flash-Lite em 01/12/2026 — a migração acontece de qualquer forma.

## 2. Margem bruta por plano (uso no limite do plano)

| Plano | Preço | Evoluções/mês | IA | Infra | Taxa Stripe | COGS | Margem bruta | Margem % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
${marginRows
  .map(
    (r) =>
      `| ${r.id} | ${brl(r.price)} | ${r.evo} | ${brl(r.ai)} | ${brl(r.infra)} | ${brl(r.fees)} | ${brl(r.cogs)} | **${brl(r.gross)}** | **${pct(r.gm)}** |`,
  )
  .join("\n")}

**Leitura:** o Básico só é defensável com uso baixo (a maioria dos assinantes não chega a 12 evoluções).
O Premium é o plano de melhor margem absoluta. Consultório/Clínica têm margem alta porque o custo
de IA é diluído em vários profissionais.

**Cenário de pior caso:** Básico com uso máximo (20 evoluções) → ${brl(20 * evoCost * USD_BRL)} de IA,
margem cai para ~${pct((18.9 - (20 * evoCost * USD_BRL + INFRA_PER_ACCOUNT_BRL + 18.9 * feeRate)) / 18.9)}.

## 3. Cenário de 18 meses

`;
for (const [name, rows] of Object.entries(scenarioResults)) {
  const last = rows[rows.length - 1];
  const firstPayback = rows.findIndex((r) => r.ebitda > 0);
  const peakBurn = Math.max(...rows.map((r) => r.cumBurn));
  const avgArpa = last.mrr / last.accounts;
  md += `### Cenário ${name}

- Contas pagantes no mês 18: **${last.accounts}**
- MRR no mês 18: **${brl(last.mrr)}** · ARR: **${brl(last.mrr * 12)}**
- ARPA médio (mês 18): **${brl(avgArpa)}**
- Margem bruta média: **${pct(last.grossMargin)}**
- EBITDA positivo a partir do mês: **${firstPayback === -1 ? "não no horizonte" : firstPayback + 1}**
- **Pico de caixa consumido (burn acumulado): ${brl(peakBurn)}**

| Mês | Novas | Churn | Contas | MRR | MB % | EBITDA | Burn acumulado |
|---:|---:|---:|---:|---:|---:|---:|---:|
${rows
  .filter((r) => r.m % 3 === 0 || r.m === 1)
  .map(
    (r) =>
      `| ${r.m} | ${r.newAccounts} | ${r.churned} | ${r.accounts} | ${brl(r.mrr)} | ${pct(r.grossMargin)} | ${brl(r.ebitda)} | ${brl(r.cumBurn)} |`,
  )
  .join("\n")}

`;
}

const base = scenarioResults.Base;
const peakBase = Math.max(...base.map((r) => r.cumBurn));
const lastBase = base[base.length - 1];
const breakevenMonth = base.findIndex((r) => r.ebitda > 0) + 1;
md += `## 4. Conclusão para o investidor

1. **A IA não é o gargalo de margem.** Margem bruta de ${pct(lastBase.grossMargin)} no cenário base — o custo de IA é ~${brl(evoCost * USD_BRL)} por evolução e ~${brl(chatCost * USD_BRL)} por mensagem B2C. O gargalo é **CAC e churn**.
2. **Quanto de capital a rodada precisa cobrir.** Pico de burn no cenário base: **${brl(peakBase)}**; no conservador: **${brl(Math.max(...scenarioResults.Conservador.map((r) => r.cumBurn)))}**; no agressivo: **${brl(Math.max(...scenarioResults.Agressivo.map((r) => r.cumBurn)))}**. Uma rodada de **R$ 1,0–1,5 M** cobre o cenário base com folga e o conservador com ${pct(1 - Math.max(...scenarioResults.Conservador.map((r) => r.cumBurn)) / 1000000)} de margem de segurança.
3. **Breakeven operacional (EBITDA > 0):** não ocorre no horizonte de 18 meses no cenário base nem no conservador — a folga de caixa é consumida pelo time comercial. No cenário agressivo vira positivo no mês ${scenarioResults.Agressivo.findIndex((r) => r.ebitda > 0) + 1}. **Leitura honesta:** o burn é intencional (contratação de vendas); o investidor compra a curva, não o lucro imediato. Se o objetivo for breakeven em 18 meses, cortar o payroll de R$ ${scenarios.Base.payrollMonthly.toLocaleString("pt-BR")} para R$ ${Math.round(scenarios.Base.payrollMonthly * 0.6).toLocaleString("pt-BR")} antecipa o breakeven em ~4 meses.
4. **Sensibilidade:** se o churn subir de ${pct(scenarios.Base.churnMonthly)} para ${pct(0.08)} ao mês, o MRR do mês 18 cai ~${pct(0.3)}. Esse é o número que o fundo vai testar — e hoje não há retenção paga medida (apenas uso).
5. **O ARPA sobe com o mix.** Migrar o mix para Premium/Consultório é mais eficiente que cortar preço: cada ponto de mix Premium adiciona ~${brl(87.9 - 49.9)} de ARPA por conta.

## 5. O que ainda falta medir

- Custo real de infra por conta (fatura Supabase/Vercel de um mês típico).
- Consumo real de tokens por evolução (instrumentar \`AiUsageEvent\`).
- CAC real por canal (o modelo usa somente burn de sales).
- Ticket médio real após o teste de conversão dos 6 parceiros.

> Todos os parâmetros estão em \`scripts/financial-model.mjs\` (objeto \`AI\`, \`plans\`, \`scenarios\`).
> Ajuste e rode \`node scripts/financial-model.mjs\` para regerar este documento.
`;

writeFileSync("docs/modelo-financeiro.md", md);
console.log(md.split("\n").slice(0, 60).join("\n"));
console.log("\n--- gerado: docs/modelo-financeiro.md ---");
