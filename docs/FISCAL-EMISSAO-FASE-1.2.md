# Fiscal — Fase 1.2: Cancelamento NFS-e + BYOK + alerta certificado

> **Status:** implementado.
> **Pré-requisito:** Fase 1 + 1.1 (`docs/FISCAL-EMISSAO-FASE-1.md`, `FISCAL-EMISSAO-FASE-1.1.md`).

---

## 1. Cancelamento de NFS-e na UI

### Fluxo

1. Receita PJ com `FiscalDocument.status = ISSUED`
2. ADMIN clica **Cancelar NFS-e** em Financeiro → Documentação fiscal
3. Motivo opcional (máx. 255; sanitizado)
4. Server Action `cancelNfseForTransaction` → `POST /cancelar` Notaas
5. Documento fica `ISSUED` + `errorCode = CANCEL_REQUESTED` até confirmação
6. Webhook `nfse.cancelled` (ou poll **Atualizar**) → `CANCELLED`
7. Receita volta a `READY` — pode **Emitir NFS-e** de novo (nova `Idempotency-Key`)

### Segurança

| Controlo | Detalhe |
|----------|---------|
| Auth | `requireFinanceAdmin()` |
| Zod | `transactionId` + `motivo` opcional ≤255 |
| Rate limit | `FISCAL_CANCEL_RATE_LIMIT` (20/h) |
| Sanitização | `sanitizeText` no motivo |
| API key | chave do emitente (Org ou BYOK), nunca no cliente |

### Ficheiros

- `src/lib/fiscal/providers/types.ts` — `cancelNfse`
- `src/lib/fiscal/providers/notaas.ts` — `POST /cancelar`
- `src/app/actions/fiscal-nfse.ts` — `cancelNfseForTransaction`
- `src/components/dashboard/finances/FiscalExportPanel.tsx` — botão + motivo
- `src/app/api/fiscal/webhook/notaas/route.ts` — reset `fiscalExportStatus` em cancel

---

## 2. BYOK Notaas (conta própria do consultório)

### Modelo

```
Plataforma Org (default)          BYOK
─────────────────────────         ─────────────────────────────
NOTAAS_ORG_TOKEN                  API key do consultório (ntaas_…)
Projeto criado por nós            Projeto no painel Notaas deles
Upload .pfx via Org API           Certificado só no Notaas deles
externalProjectId = uuid Notaas   externalProjectId = byok_{userId}
```

### UI

Perfil → Dados fiscais → **Usar minha conta Notaas (BYOK)**  
Confirmação obrigatória de que o A1 está activo no painel Notaas.

### Webhooks BYOK

O consultório deve apontar o webhook Notaas para  
`https://<domínio>/api/fiscal/webhook/notaas`  
(com o mesmo `NOTAAS_WEBHOOK_SECRET` da plataforma, ou configurar secret partilhado).  
Alternativa: botão **Atualizar** (poll de status).

### Actions

- `saveMyNotaasByokApiKey` — guarda chave encriptada
- `clearMyNotaasByokApiKey` — remove BYOK e volta ao fluxo Org

---

## 3. Alerta de renovação de certificado

Já existia `certificateDaysUntilExp` na UI. Fase 1.2 reforça:

| Dias | Nível | UX |
|------|-------|-----|
| &gt; 30 | `ok` | Texto discreto com data |
| ≤ 30 | `warn` | Banner amarelo |
| ≤ 7 | `urgent` | Banner vermelho |
| &lt; 0 / `EXPIRED` | `expired` | Banner + CTA «Renovar certificado» |

Helper: `resolveCertificateExpiryAlert` em `issuer-readiness.ts`.  
Botão de upload muda o label para **Renovar certificado no Notaas** quando há alerta.

**Validação em produção:** confirmar que o upload de certificado no Notaas devolve `validUntil` / `daysUntilExp` e que o banner aparece para emitentes reais &lt; 30 dias.

---

## 4. Testes

```bash
npm run test:fiscal-sim          # simulação offline emit→cancel→reemit (sem API Notaas)
npm run test:appointment-libs    # inclui fiscal-issuer + simulação
```

---

## 5. Fora de escopo / próximo

- Adapter Focus
- Emissão em lote
- Notificação e-mail/push de certificado a expirar (só UI in-app por agora)
- Validação remota da API key BYOK (probe Notaas) — formato Zod apenas
