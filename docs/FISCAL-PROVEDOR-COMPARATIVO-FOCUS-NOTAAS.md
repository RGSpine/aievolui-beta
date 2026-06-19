# Comparativo de provedores NFS-e — Focus NFe vs Notaas (AI.Evolui)

> **Status:** análise para decisão de Fase 1 (emissão NFS-e PJ).
> **Escopo:** receitas de pacientes/serviços de saúde via **Consultório Financeiro**.
> **Atualizado:** junho/2026 (preços públicos nos sites dos fornecedores).

---

## 1. Contexto AI.Evolui

| Factor | Implicação |
|--------|------------|
| Base de utilizadores | Maioria **PF** (Receita Saúde → Fase 0 CSV, sem provedor) |
| Subconjunto PJ | ME/EPP consultório — alvo da integração API |
| Volume estimado | 20–150 NFS-e/mês por consultório PJ (consultas + pacotes) |
| Modelo SaaS | Multi-tenant: **1 conta plataforma**, N CNPJs emitentes |
| Stack | Next.js, Server Actions, Prisma, webhooks em `/api/fiscal/webhook` |
| Prazo regulatório | NFS-e Nacional obrigatória ME/EPP Simples a partir de **01/09/2026** |

**Necessidade técnica mínima (Fase 1):**

- REST JSON (TypeScript nativo).
- Webhooks assíncronos (prefeitura lenta).
- Upload certificado **A1** por emitente.
- Suporte **NFS-e Nacional** + municípios legados durante transição.
- Sandbox para CI/E2E.
- Multi-CNPJ sem cobrar «por consultório» de forma proibitiva.

---

## 2. Resumo executivo

| Critério | Focus NFe | Notaas | Vencedor p/ AI.Evolui |
|----------|-----------|--------|------------------------|
| Adequação multi-tenant SaaS | Boa (Growth) | **Excelente** (SaaS Pro) | **Notaas** |
| Custo baixo volume (<100/mês) | R$ 89,90 fixo | **Grátis até 50** | **Notaas** (POC) |
| Custo médio (500/mês multi-CNPJ) | Start R$ 113,90 | Dev R$ 99 | Empate |
| Cobertura municipal | **3000+** + R$ 199/município novo | Não divulgado igual | **Focus** |
| Maturidade / track record | **Alta** (anos no mercado) | Média (produto recente) | **Focus** |
| DX / onboarding dev | Ticket suporte | **Self-service + docs** | **Notaas** |
| White label | Não foco | **SaaS Pro** | **Notaas** |
| Idempotência API | Documentada parcial | **Header nativo** | **Notaas** |
| NFS-e Nacional | Sim | Sim | Empate (validar sandbox) |

### Recomendação

| Fase | Provedor | Motivo |
|------|----------|--------|
| **POC / Fase 1 MVP** | **Notaas (Free → Dev)** | Custo zero inicial, API moderna, multi-CNPJ cedo, idempotência |
| **Produção escalada (100+ consultórios PJ)** | **Reavaliar Focus Growth** ou Notaas SaaS Pro | Focus ganha em cobertura municipal garantida e histórico |
| **Híbrido (risco baixo)** | Abstração `FiscalProvider` com **Notaas default** + adapter Focus | Permite trocar sem refactor de domínio |

**Não escolher um só forever** — encapsular atrás de `src/lib/fiscal/providers/`.

---

## 3. Preços (públicos, jun/2026)

### 3.1 Focus NFe

Fonte: [focusnfe.com.br/precos](https://focusnfe.com.br/precos/)

| Plano | Mensalidade | Notas incluídas | Extra | CNPJs |
|-------|-------------|-----------------|-------|-------|
| **Solo** | R$ 89,90 | 100 total (emitidas **ou** recebidas) | R$ 0,10 | 1 |
| **Start** | R$ 113,90 | 100 **por CNPJ** | R$ 0,10 | 3 (+ R$ 37,90/CNPJ) |
| **Growth** | R$ 548,00 | 4.000 | R$ 0,12 | Ilimitados |
| Enterprise | Sob consulta | Custom | Custom | Ilimitados |

Extras:

- **30 dias** trial.
- Sem setup / sem fidelidade.
- Município novo não integrado: **R$ 199** fixo, ~15 dias.
- Cobrança: boleto/PIX; ciclo dia 25→24.
- Webhooks: incluídos (sem custo adicional declarado).

### 3.2 Notaas

Fonte: [notaas.com.br](https://notaas.com.br/)

| Plano | Mensalidade | Notas incluídas | Extra | CNPJs |
|-------|-------------|-----------------|-------|-------|
| **Free** | R$ 0 | 50 | R$ 0,50 | 1 |
| **Dev** | R$ 99 | 500 | R$ 0,25 | 3 |
| **SaaS Pro** | R$ 249 | 2.000 | R$ 0,15 | **Ilimitados** |
| Enterprise | R$ 749 | 10.000 | R$ 0,09 | Ilimitados |

Extras:

- Webhooks + HMAC em **todos** os planos (incl. Free).
- Sandbox isolado (Dev+).
- White label: SaaS Pro+.
- Idempotency-Key nativo.
- Self-service (sem call de vendas).

### 3.3 Simulação de custo mensal — AI.Evolui

Premissas: plataforma paga **1 conta**; cada consultório PJ emite suas notas (CNPJ próprio).

| Cenário | Focus | Notaas |
|---------|-------|--------|
| POC (5 PJ × 10 notas = 50) | R$ 89,90 (Solo) | **R$ 0** (Free) |
| Early (30 PJ × 15 notas = 450) | R$ 113,90 + extras | **R$ 99** (Dev, 500 incl.) |
| Escala (200 PJ × 20 notas = 4000) | **R$ 548** (Growth) | R$ 249 + 2000×0,15 = **R$ 549** |
| 1 consultório solo (80 notas) | R$ 89,90 | R$ 0 + 30×0,50 = **R$ 15** |

**Repasse ao cliente AI.Evolui (sugestão):**

- Incluir no PRO: até 30 NFS-e/mês (Notaas Free cobre ~1 PJ).
- Add-on «Fiscal PJ»: R$ 29–49/mês + custo marginal do provedor.
- Ou: consultório traz **própria API key** (modelo BYOK) — reduz custo plataforma.

---

## 4. Comparativo técnico detalhado

### 4.1 API e integração

| Aspecto | Focus NFe | Notaas |
|---------|-----------|--------|
| Protocolo | REST + JSON | REST + JSON |
| Autenticação | HTTP Basic (token produção/homolog) | `X-API-Key` |
| Ambientes | Homolog + produção | Sandbox isolado + produção |
| Emissão NFS-e | POST `/v2/nfse` (ref. docs Focus) | POST `/api/v1/emitir` |
| Consulta status | GET + webhook | GET + webhook HMAC-SHA256 |
| Idempotência | Referência externa (`ref`) | `Idempotency-Key` header |
| Certificado A1 | Upload base64 na API | Upload API ou dashboard |
| NF-e / NFC-e | Sim (não prioritário saúde) | Sim |
| NFS-e Nacional | Anunciado (reforma) | Anunciado |
| SDK oficial | Exemplos community | Node, Python, PHP, Go |

**AI.Evolui:** TypeScript server-side — ambos adequados; Notaas API mais «SaaS-native».

### 4.2 Webhooks e assincronia

Emissão municipal pode levar **segundos a minutos**. Ambos suportam callback.

| | Focus | Notaas |
|---|-------|--------|
| Webhook | Sim | Sim + **HMAC** |
| Retry | Sim | Exponential + DLQ (marketing) |
| Implementação AI.Evolui | `POST /api/fiscal/webhook/focus` | `POST /api/fiscal/webhook/notaas` |

**Preferência:** Notaas (assinatura HMAC alinhada com Stripe webhooks já no projeto).

### 4.3 Multi-CNPJ (crítico para SaaS)

Cada profissional PJ = emitente distinto (CNPJ + certificado A1 próprio).

| | Focus Solo | Focus Start | Focus Growth | Notaas Free | Notaas SaaS Pro |
|---|------------|-------------|--------------|-------------|-----------------|
| CNPJs | 1 | 3 (+ extra) | Ilimitados | 1 | **Ilimitados** |
| Custo multi | Growth cedo | R$ 37,90/CNPJ extra | R$ 548 flat | 1 PJ só | **R$ 249** |

Para AI.Evolui com dezenas de PJ: **Notaas SaaS Pro** ou **Focus Growth** — ponto de equilíbrio ~2000 notas/mês.

### 4.4 Cobertura geográfica

| | Focus | Notaas |
|---|-------|--------|
| Municípios integrados | **3000+** declarados | Não especifica número |
| Município novo | **Garantia R$ 199 / 15 dias** | Contatar suporte |
| Risco consultório interior | **Menor (Focus)** | Validar antes de vender |

**Mitigação AI.Evolui:** no onboarding PJ, validar município via API antes de prometer emissão.

### 4.5 Certificado digital

| | Focus | Notaas |
|---|-------|--------|
| Tipo aceite | **A1 apenas** (eCPF produtor rural) | A1 |
| A3 hardware | **Não** | Não |
| Armazenamento | Servidor Focus (padrão mercado) | AES-256 repouso (marketing) |

**AI.Evolui:** upload via Server Action encriptado; nunca `NEXT_PUBLIC_`; considerar Vercel Blob **private** ou KMS.

### 4.6 Saúde — códigos de serviço

NFS-e exige código municipal / LC 116 (ex.: 04.01 — medicina, 04.02 — odontologia — variam por município).

| Responsabilidade | Quem |
|------------------|------|
| Código correto ISS | **Profissional + contador** |
| AI.Evolui | Default por `User.profession` + override |
| Provedor | Validação schema, não assessoria fiscal |

**Focus** tem mais histórico com prefeituras «difíceis»; **Notaas** depende de validação empírica por município-alvo dos beta testers.

### 4.7 Observabilidade e SLA

| | Focus | Notaas |
|---|-------|--------|
| Uptime declarado | 99,9% | 99,9% (Enterprise 99,95%) |
| Status page | focusnfe.com.br | status.notaas.com.br |
| Suporte | Ticket (dev-to-dev) | Docs + ticket |

---

## 5. Matriz de decisão ponderada

Pesos calibrados para AI.Evolui (multi-tenant SaaS saúde, Fase 1):

| Critério | Peso | Focus (1–5) | Notaas (1–5) |
|----------|------|-------------|--------------|
| Custo POC / early | 20% | 3 | **5** |
| Multi-CNPJ SaaS | 20% | 4 | **5** |
| Cobertura municipal | 15% | **5** | 3 |
| DX / velocidade integração | 15% | 3 | **5** |
| Webhooks / segurança | 10% | 4 | **5** |
| Maturidade / risco fornecedor | 10% | **5** | 3 |
| NFS-e Nacional / reforma | 10% | 4 | 4 |
| **Score ponderado** | | **3,95** | **4,45** |

---

## 6. Arquitetura recomendada (independente do provedor)

```
src/lib/fiscal/
  providers/
    types.ts              # FiscalProvider interface
    notaas.ts             # implementação default
    focus.ts              # implementação alternativa
  emit-nfse.ts            # orquestra FinancialTransaction → provider
  webhook-handlers/
    notaas.ts
    focus.ts

prisma:
  FiscalIssuerProfile     # CNPJ, certificado ref, provider, externalId
  FiscalDocument          # transactionId, status, number, pdfUrl, xmlUrl
```

**Interface mínima:**

```ts
interface FiscalProvider {
  name: "notaas" | "focus";
  registerIssuer(input: RegisterIssuerInput): Promise<{ externalIssuerId: string }>;
  emitNfse(input: EmitNfseInput): Promise<{ externalDocId: string }>;
  cancelNfse(externalDocId: string, reason: string): Promise<void>;
  parseWebhook(req: Request): Promise<WebhookEvent>;
}
```

Variável de ambiente: `FISCAL_PROVIDER=notaas|focus` (default `notaas` em dev).

---

## 7. Plano de validação antes de produção

### 7.1 Checklist Notaas (se escolhido como default)

- [ ] Conta sandbox + API key de teste.
- [ ] Emitir NFS-e teste para **3 municípios** dos beta testers (capitais + interior).
- [ ] Validar webhook HMAC em preview Vercel.
- [ ] Cancelamento/substituição de nota teste.
- [ ] Confirmar suporte NFS-e Nacional no sandbox (pré-set/2026).

### 7.2 Checklist Focus (fallback / município não coberto Notaas)

- [ ] Homologação 30 dias.
- [ ] Mesmos 3 municípios.
- [ ] Comparar latência e taxa de rejeição.

### 7.3 Critério go/no-go Fase 1

| Gate | Meta |
|------|------|
| Taxa autorização sandbox | ≥ 95% nos municípios-alvo |
| Tempo médio emissão | < 60s p95 |
| Webhook entrega | 100% em 5 min |
| Custo plataforma | < R$ 500/mês até 100 PJ ativos |

---

## 8. Riscos por provedor

| Risco | Focus | Notaas |
|-------|-------|--------|
| Fornecedor descontinua | Baixo | Médio |
| Município não suportado | Baixo (R$ 199) | Médio |
| Preço sobe com escala | Growth step | Linear por nota |
| Lock-in API | Médio | Médio |
| Reforma tributária 2026 | Ambos precisam atualizar | Ambos |

**Mitigação universal:** `FiscalProvider` abstraction + export manual JSON (Fase 0) como fallback.

---

## 9. Decisão final proposta

1. **Implementar Fase 0** (CSV Receita Saúde) — **sem provedor**, custo R$ 0.
2. **Fase 1 POC:** integrar **Notaas Free/Dev** — validar 3 municípios com 5–10 beta PJ.
3. **Produção:** manter Notaas se gates OK; caso município falhe, **adapter Focus** só para esse emitente.
4. **Pricing AI.Evolui:** add-on «Emissão NFS-e» ou BYOK; não subsídiar ilimitado no PRO.

---

## 10. Referências

- [Focus NFe — Preços](https://focusnfe.com.br/precos/)
- [Focus NFe — API NFSe](https://focusnfe.com.br/produtos/nota-fiscal-servico-nfse/)
- [Notaas — Pricing](https://notaas.com.br/)
- [NFS-e Nacional — ME/EPP set/2026](https://www.gov.br/nfse/pt-br/noticias/nfs-e-e-simples-nacional-obrigatoriedade-de-emissao-atraves-do-emissor-nacional)
- Spec Fase 0: `docs/FISCAL-EMISSAO-FASE-0.md`
