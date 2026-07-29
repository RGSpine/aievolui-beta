# Fiscal — Fase 1: Emissão NFS-e (Notaas)

> **Status:** implementado (Fase 1).
> **Pré-requisito:** Fase 0 (`docs/FISCAL-EMISSAO-FASE-0.md`).
> **Provedor default:** [Notaas](https://docs.notaas.com.br/docs/) — adapter Focus reservado para Fase 1.1.

---

## 1. Objetivo

Emitir **NFS-e** automaticamente para receitas PJ (`PJ_SIMPLES` / `PJ_PRESUMIDO`) já registadas no Consultório Financeiro, via API Notaas, com confirmação assíncrona por webhook HMAC.

| Persona | Fase 0 | Fase 1 |
|---------|--------|--------|
| PF (carnê-leão) | CSV Receita Saúde | Sem alteração |
| PJ (CNPJ) | Pré-visualização JSON | **Emitir NFS-e** + status + PDF/XML via webhook |

---

## 2. Arquitetura

```
UI (FiscalExportPanel)
  → emitNfseForTransaction (Server Action)
    → buildNfseEmitPayload
    → resolveFiscalProvider() → notaasProvider.emitNfse
    → FiscalDocument (QUEUED/PROCESSING)

Notaas webhook POST /api/fiscal/webhook/notaas
  → verifyNotaasWebhookSignature (HMAC sha256)
  → atualiza FiscalDocument (ISSUED / ERROR / documents_ready)
  → FinancialTransaction.fiscalExportStatus = EXPORTED
```

### Abstração `FiscalProvider`

- `src/lib/fiscal/providers/types.ts` — interface comum
- `src/lib/fiscal/providers/notaas.ts` — implementação Notaas
- `src/lib/fiscal/providers/index.ts` — `resolveFiscalProvider()` lê `FISCAL_PROVIDER` (default `notaas`)

---

## 3. Schema Prisma

Migração: `20260620120000_fiscal_phase1_nfse`

### Enums

- `FiscalDocumentStatus`: `QUEUED`, `PROCESSING`, `ISSUED`, `ERROR`, `CANCELLED`
- `FiscalProviderKind`: `NOTAAS`, `FOCUS`

### `User` (campos novos)

- `nfseServiceCode` — código LC 116 (ex. `04.01`)
- `nfseIssAliquotaPercent` — alíquota ISS (0–20)

### `FiscalDocument`

Relação 1:1 com `FinancialTransaction`:

- `externalInvoiceId`, `idempotencyKey` (`tx_{transactionId}`)
- `nfseNumber`, `nfseAccessKey`, `pdfUrl`, `xmlUrl`
- `webhookDeliveryIds[]` — idempotência de webhooks
- `errorCode`, `errorMessage`

---

## 4. Variáveis de ambiente (servidor)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `NOTAAS_API_KEY` | Sim (emissão) | Chave API Notaas |
| `NOTAAS_WEBHOOK_SECRET` | Recomendada | HMAC dos webhooks |
| `NOTAAS_API_BASE_URL` | Não | Default `https://platform.notaas.com.br/api/v1` |
| `FISCAL_PROVIDER` | Não | `notaas` (default), `none`/`off`, `focus` (stub) |

**Nunca** usar prefixo `NEXT_PUBLIC_` nestas chaves.

Webhook URL (produção): `https://<domínio>/api/fiscal/webhook/notaas`

---

## 5. Fluxos

### 5.1 Perfil PJ

1. Regime `PJ_SIMPLES` ou `PJ_PRESUMIDO`
2. CNPJ, código de serviço NFS-e, alíquota ISS
3. Paciente com CPF + consentimento fiscal (igual Fase 0)

### 5.2 Emissão

1. Profissional clica **Emitir NFS-e** na receita (Consultório Financeiro)
2. Server Action valida dados, rate limit (`FISCAL_EMIT_RATE_LIMIT`: 30/h)
3. POST Notaas `/emitir` com `Idempotency-Key: tx_{id}`
4. `FiscalDocument` criado; UI mostra «processando»
5. Webhook `nfse.issued` → status `ISSUED`, receita `EXPORTED`
6. Botão **Atualizar** chama `refreshNfseDocumentStatus` (poll manual)

### 5.3 Eventos webhook

| Evento | Ação |
|--------|------|
| `nfse.issued` | `ISSUED`, grava número/chave, marca receita exportada |
| `nfse.error` | `ERROR`, grava código/mensagem |
| `nfse.documents_ready` | Atualiza `pdfUrl` / `xmlUrl` |
| `nfse.cancelled` | `CANCELLED` |

---

## 6. Segurança

- Emissão e perfil fiscal: Server Actions autenticadas (Supabase + Prisma)
- Webhook: corpo raw + HMAC `sha256=` (timing-safe)
- Rate limiting em emissão e export CSV
- CPF/CNPJ validados com Zod antes de persistir ou emitir
- Deduplicação por `webhookDeliveryIds` e `idempotencyKey`

---

## 7. Testes

```bash
npm run test:appointment-libs   # inclui build-nfse-payload.test.ts
npm run typecheck:all
```

---

## 8. Fora de escopo (Fase 1)

- Adapter Focus NFe (→ Fase 1.1+)
- Cancelamento de NFS-e pela UI → **Fase 1.2**
- Certificado A1 no servidor (só via Notaas Org / BYOK)
- NFS-e Nacional vs municipal (Notaas abstrai; validar com contador)
- Emissão em lote

---

## 9. Deploy

```bash
npx prisma migrate deploy
npx prisma generate
```

Configurar env na Vercel e registrar webhook no painel Notaas.
