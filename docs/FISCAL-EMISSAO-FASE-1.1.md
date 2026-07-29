# Fiscal — Fase 1.1: Multi-emitente (Notaas Org API)

> **Status:** implementado.
> **Pré-requisito:** Fase 1 (`docs/FISCAL-EMISSAO-FASE-1.md`).

---

## Problema resolvido

Cada consultório PJ precisa do **próprio CNPJ + certificado A1** para emitir NFS-e real. A plataforma AI.Evolui usa **uma conta Notaas** (empresa de software) e regista cada profissional como **projeto emitente** separado.

```
AI.Evolui (org Notaas + NOTAAS_ORG_TOKEN)
  ├── Projeto: Clínica A (CNPJ A + cert A1 de A)
  ├── Projeto: Clínica B (CNPJ B + cert A1 de B)
  └── …
```

---

## Princípios de segurança

| Dado | Onde fica |
|------|-----------|
| Certificado `.pfx` | **Só no Notaas** — upload directo, nunca persistido no AI.Evolui |
| Senha do certificado | Memória durante o request apenas |
| API key do projeto (`ntaas_…`) | BD encriptada (`encryptedProjectApiKey`) |
| Org token (`ntaas_org_…`) | `.env` / Vercel — só servidor |

---

## Schema: `FiscalIssuerProfile`

1:1 com `User` (PJ). Campos principais:

- `externalProjectId` — ID no Notaas
- `encryptedProjectApiKey` — chave de emissão do consultório
- `certificateStatus`, `certificateValidUntil`
- Endereço fiscal do emitente

---

## Fluxo do profissional PJ

1. **Perfil → Dados fiscais:** CNPJ, razão social, endereço, código serviço, ISS
2. **Guardar** → cria/atualiza `FiscalIssuerProfile`
3. **Registar emitente no Notaas** → `POST /org/projects`
4. **Enviar certificado A1** → `POST /org/projects/{id}/certificate` (multipart)
5. Sistema cria API key do projeto e guarda encriptada
6. **Financeiro → Emitir NFS-e** usa a chave **desse** consultório

---

## Variáveis de ambiente (servidor)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `NOTAAS_ORG_TOKEN` | Sim (multi-emitente) | Token `ntaas_org_…` com scopes `projects:write`, `certificates:write`, `api_keys:manage` |
| `FISCAL_SECRETS_ENCRYPTION_KEY` | Recomendada | Chave para encriptar API keys em repouso (ou reutiliza `DOCUMENT_SHARE_LINK_SECRET`) |
| `NOTAAS_API_KEY` | Legacy / dev | Chave da conta plataforma — usada só se `NOTAAS_ORG_TOKEN` ausente |

Criar org token: Notaas Dashboard → **Settings → API Tokens**.

---

## Modos de operação

| Modo | Condição | Comportamento |
|------|----------|---------------|
| **Multi-emitente** | `NOTAAS_ORG_TOKEN` definido | Emissão exige emitente + certificado por user |
| **Legacy** | Só `NOTAAS_API_KEY` | Emissão pela conta única (POC / dev) |

---

## Ficheiros principais

- `src/lib/fiscal/providers/notaas-org.ts` — Org API
- `src/app/actions/fiscal-issuer.ts` — sync, upload certificado
- `src/lib/fiscal/issuer-readiness.ts` — validação de prontidão
- `src/components/dashboard/FiscalIssuerPanel.tsx` — UI certificado

---

## Testes

```bash
npm run test:appointment-libs   # inclui fiscal-issuer.test.ts
```

---

## Limitações / próximos passos

- Renovação de certificado (re-upload) — suportado via mesmo endpoint
- Alerta de expiração &lt; 30 dias — UI reforçada (banner warn/urgent/expired)
- Cancelamento NFS-e na UI — **Fase 1.2** (`docs/FISCAL-EMISSAO-FASE-1.2.md`)
- BYOK (consultório traz própria conta Notaas) — **Fase 1.2**