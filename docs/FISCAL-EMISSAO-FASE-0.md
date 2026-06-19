# Fiscal — Fase 0: Compliance assistido (Receita Saúde + preparação NFS-e)

> **Status:** implementado (Fase 0).
> **Contexto:** estudo de viabilidade em `docs/FISCAL-PROVEDOR-COMPARATIVO-FOCUS-NOTAAS.md`.
> **Princípio:** o AI.Evolui **não emite** documento fiscal nesta fase — prepara dados, exporta CSV oficial e educa o profissional.

---

## 1. Objetivo

Reduzir atrito legal para receitas já registadas no **Consultório Financeiro**, sem integração com Receita Federal (sem API oficial do Receita Saúde) nem com provedor NFS-e.

| Persona | Documento fiscal correto | Entrega Fase 0 |
|---------|--------------------------|----------------|
| PF (carnê-leão) | **Receita Saúde** | Export CSV Carnê-Leão Web + checklist |
| PJ (CNPJ) | **NFS-e** | Pré-visualização JSON + checklist (emissão manual ou Fase 1) |
| Qualquer | Recibo PDF clínico (`RECIBO`) | Aviso: **não substitui** fiscal |

---

## 2. Fora de escopo (Fase 0)

- Emissão automática de NFS-e (→ Fase 1).
- Integração Receita Saúde via app/RPA/scraping Gov.br.
- Armazenamento de certificado digital A1.
- Cálculo de ISS, retenções ou carnê-leão.
- Alteração do fluxo de `RECIBO` clínico em `generate-document`.

---

## 3. Schema Prisma (mínimo)

### 3.1 `User` — perfil fiscal do profissional

```prisma
enum FiscalRegime {
  PF_CARNE_LEAO   // pessoa física — Receita Saúde
  PJ_SIMPLES      // ME/EPP Simples — NFS-e Nacional (Fase 1)
  PJ_PRESUMIDO    // Lucro presumido/real
  UNSPECIFIED     // default até wizard
}

model User {
  // ... campos existentes ...
  fiscalRegime           FiscalRegime @default(UNSPECIFIED) @map("fiscal_regime")
  /**
   * CPF do profissional (11 dígitos, só números). Obrigatório para export Receita Saúde.
   * Dado sensível LGPD — nunca expor ao cliente browser sem necessidade.
   */
  professionalCpf        String?      @map("professional_cpf") @db.VarChar(11)
  /**
   * CNPJ quando PJ (14 dígitos). Fase 0: só armazenar; Fase 1: emissor NFS-e.
   */
  professionalCnpj       String?      @map("professional_cnpj") @db.VarChar(14)
  /**
   * Código ocupação Carnê-Leão (3 dígitos): 225 médico, 226 odonto, 230 fono,
   * 231 fisio, 232 TO, 255 psicólogo. Derivável de profession com override manual.
   */
  carneLeaoOccupationCode String?     @map("carne_leao_occupation_code") @db.VarChar(3)
}
```

**Mapeamento automático `profession` → código ocupação** (override na UI):

| `User.profession` | Código |
|-------------------|--------|
| Medico | 225 |
| Cirurgiao-Dentista | 226 |
| Fonoaudiologo | 230 |
| Fisioterapeuta | 231 |
| Terapeuta-Ocupacional | 232 |
| Psicologo | 255 |
| Outros | null → profissional escolhe manualmente |

### 3.2 `Patient` — dados do tomador/beneficiário

```prisma
model Patient {
  // ... campos existentes ...
  /**
   * CPF (11 dígitos). Opcional até o profissional solicitar export fiscal.
   */
  cpf                   String?  @db.VarChar(11)
  /**
   * CPF de quem pagou, quando diferente do beneficiário (menor/responsável).
   * Null = mesmo que cpf.
   */
  payerCpf              String?  @map("payer_cpf") @db.VarChar(11)
  /**
   * Consentimento explícito para uso fiscal (LGPD). Obrigatório antes de persistir CPF.
   */
  fiscalDataConsentAt   DateTime? @map("fiscal_data_consent_at") @db.Timestamptz(6)
}
```

### 3.3 `FinancialTransaction` — rastreio de export (sem nota emitida)

```prisma
enum FiscalExportStatus {
  NOT_APPLICABLE   // despesa ou regime não configurado
  PENDING          // receita elegível, dados incompletos
  READY            // dados completos, pronto para export
  EXPORTED         // CSV gerado pelo sistema (pode reexportar)
}

model FinancialTransaction {
  // ... campos existentes ...
  fiscalExportStatus     FiscalExportStatus @default(NOT_APPLICABLE) @map("fiscal_export_status")
  fiscalExportedAt       DateTime?          @map("fiscal_exported_at") @db.Timestamptz(6)
  /**
   * Hash do conteúdo exportado — detectar alteração posterior (valor/data/CPF).
   */
  fiscalExportContentHash String?         @map("fiscal_export_content_hash") @db.VarChar(64)
}
```

**Regra:** `kind = EXPENSE` → sempre `NOT_APPLICABLE`. `kind = INCOME` + `fiscalRegime = PF_CARNE_LEAO` → calcular status.

---

## 4. Validação (Zod)

Novo módulo `src/lib/fiscal/validation.ts`:

- `validateCpf(digits: string): boolean` — dígitos verificadores (não aceitar sequências inválidas conhecidas).
- `validateCnpj(digits: string): boolean` — Fase 0 só validação; uso pleno na Fase 1.
- `normalizeTaxId(raw: string): string | null` — strip pontuação.
- Schemas:
  - `updateFiscalProfileSchema` (regime, CPF/CNPJ profissional, código ocupação).
  - `updatePatientFiscalSchema` (cpf, payerCpf, consent checkbox).
  - `fiscalExportBatchSchema` (transactionIds[], max 1000).

**Segurança:** CPF nunca logado em texto claro; mascarar em UI (`***.456.789-**`).

---

## 5. Export CSV — Receita Saúde (Carnê-Leão Web)

Lib: `src/lib/fiscal/receita-saude-csv.ts`

Referência oficial: [FAQ Receita Saúde — importação em lote](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/conformidade/perguntas-e-respostas-receita-saude) e pacote [Modelos Escrituração Carnê-Leão Web](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/escrituracao-do-carne-leao/escrituracao-carne-leao.zip/view).

### 5.1 Formato

- CSV, separador `;`, encoding UTF-8 com BOM (Excel Windows).
- Máximo **1000 linhas** por ficheiro (particionar lotes na UI se necessário).
- Todas as linhas do mesmo **ano-calendário** (validar `occurredAt`).

### 5.2 Campos por linha (16 colunas)

| # | Campo | Valor AI.Evolui |
|---|-------|-----------------|
| 1 | Data pagamento | `occurredAt` → `DD/MM/AAAA` |
| 2 | Código rendimento | fixo `R01.001.001` |
| 3 | Código ocupação | `User.carneLeaoOccupationCode` |
| 4 | Valor pagamento | `amountCents/100` → `1500,00` (vírgula decimal, sem milhar) |
| 5 | Valor dedução | vazio |
| 6 | Descrição | `description` ou serviço do catálogo (≤255 chars) |
| 7 | Recebido de | fixo `PF` |
| 8 | CPF pagador | `patient.payerCpf ?? patient.cpf` |
| 9 | CPF beneficiário | `patient.cpf` |
| 10 | Ind. CPF não informado | vazio |
| 11 | CNPJ | vazio |
| 12 | Indicador IRRF | vazio |
| 13 | Valor IRRF | vazio |
| 14 | Indicador recibo | fixo `S` |
| 15 | CPF profissional | `User.professionalCpf` |
| 16 | Registro profissional | `User.councilNumber` (≤15) ou vazio se único registro |

### 5.3 Pré-condições por transação

| Campo | Origem |
|-------|--------|
| `kind = INCOME` | obrigatório |
| `patientId` | obrigatório |
| `patient.cpf` + consent | obrigatório |
| `User.professionalCpf` | obrigatório |
| `User.carneLeaoOccupationCode` | obrigatório |
| `User.councilNumber` | recomendado |

Transações incompletas → status `PENDING` + lista de campos em falta na UI.

### 5.4 Server Action

`src/app/actions/fiscal-export.ts`:

```ts
export async function exportReceitaSaudeCsv(input: { transactionIds: string[] })
  : Promise<ActionResult<{ csvBase64: string; filename: string; warnings: string[] }>>
```

- Auth + ownership de cada `FinancialTransaction`.
- Rate limit: `enforceRateLimit(\`fiscal-export:${userId}\`, { max: 10, windowSec: 3600 })`.
- Após sucesso: `fiscalExportStatus = EXPORTED`, `fiscalExportedAt`, `fiscalExportContentHash`.
- Se dados alterados depois (hash diferente) → badge «Reexportar recomendado».

---

## 6. UI

### 6.1 Wizard fiscal no Perfil (`/dashboard/profile`)

Nova secção **«Dados fiscais»** (abaixo de conselho/endereço):

1. **Regime tributário** — radio: PF (Receita Saúde) / PJ (NFS-e em breve) / Ainda não sei.
2. **CPF profissional** — input mascarado; tooltip «Mesmo CPF do Carnê-Leão Web».
3. **Código ocupação** — auto a partir de `profession`, editável.
4. **CNPJ** — visível só se regime PJ; disabled com badge «Emissão automática em breve».
5. Disclaimer legal: «O AI.Evolui não substitui contador nem emite documento fiscal nesta versão.»

Ficheiros: `src/app/dashboard/profile/page.tsx`, `src/app/actions/profile.ts`.

### 6.2 CPF na ficha do paciente

Secção colapsável **«Dados fiscais (opcional)»**:

- CPF beneficiário + CPF pagador (opcional).
- Checkbox consentimento: «Autorizo o uso destes dados para exportação fiscal (Receita Saúde/NFS-e).»
- Link para política de privacidade.

Ficheiro: `src/app/dashboard/patients/[id]/page.tsx`.

### 6.3 Consultório Financeiro (`/dashboard/finances`)

**Lista de transações (receitas):**

| Badge | Significado |
|-------|-------------|
| — | Despesa ou não aplicável |
| 🟡 Pendente | Falta CPF/regime/profissional |
| 🟢 Pronto | Pode exportar |
| ✓ Exportado | CSV já gerado (verificar hash) |

**Acções:**

- Por linha: «Preparar fiscal» → modal com checklist + link «Abrir Carnê-Leão Web».
- Selecção múltipla (checkbox) + «Exportar Receita Saúde (CSV)».
- Banner fixo no topo:

> **Recibo PDF ≠ Receita Saúde.** O documento gerado em «Gerar documento» é comprovante clínico. Para PF, use Receita Saúde (App Receita Federal ou importação CSV abaixo).

**PJ:** botão «Pré-visualizar NFS-e» → JSON read-only com tomador/serviço/valor (sem emitir).

Componente novo: `src/components/dashboard/finances/FiscalExportPanel.tsx`.

### 6.4 Links externos (deep links estáveis)

| Destino | URL |
|---------|-----|
| Carnê-Leão Web | `https://www.gov.br/pt-br/servicos/obter-autorizacao-para-acesso-ao-carnê-leao-web` → redirect e-CAC |
| FAQ Receita Saúde | `https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/conformidade/perguntas-e-respostas-receita-saude` |
| App Receita Federal | links Play Store / App Store (FAQ oficial) |

---

## 7. Fluxo end-to-end (PF)

```
Profissional regista receita (manual / agente / venda pacote)
  → FinancialTransaction (INCOME + patientId)
  → Sistema calcula fiscalExportStatus
  → Profissional completa CPF paciente + perfil fiscal
  → Status READY
  → Export CSV (1–1000 linhas)
  → Importar no Carnê-Leão Web → Receita Saúde emitido pela RFB
  → fiscalExportStatus = EXPORTED
```

---

## 8. LGPD e segurança

| Requisito | Implementação |
|-----------|---------------|
| Minimização | CPF opcional até export |
| Consentimento | `Patient.fiscalDataConsentAt` obrigatório |
| Acesso | Server Actions + Prisma; nunca Supabase REST no cliente |
| Logs | Sem CPF em logs/audit trail — usar IDs |
| Retenção | Política: CPF removido se paciente apagado (Cascade já no `Patient`) |
| CSP | Sem novos domínios externos além de gov.br (links `target=_blank`) |

---

## 9. Ficheiros a criar/alterar

| Área | Caminho |
|------|---------|
| Migração Prisma | `prisma/migrations/…_fiscal_phase0/` |
| Validação CPF/CNPJ | `src/lib/fiscal/validation.ts` |
| CSV Receita Saúde | `src/lib/fiscal/receita-saude-csv.ts` |
| Mapeamento ocupação | `src/lib/fiscal/carne-leao-occupation.ts` |
| Status por transação | `src/lib/fiscal/transaction-fiscal-status.ts` |
| Server Actions | `src/app/actions/fiscal-export.ts`, `src/app/actions/fiscal-profile.ts` |
| Perfil | `src/app/dashboard/profile/page.tsx` |
| Ficha paciente | `src/app/dashboard/patients/[id]/page.tsx` |
| Financeiro | `src/app/dashboard/finances/page.tsx` |
| UI export | `src/components/dashboard/finances/FiscalExportPanel.tsx` |
| Testes | `src/lib/fiscal/__tests__/receita-saude-csv.test.ts` |

---

## 10. Critérios de aceite

- [ ] Profissional PF configura regime + CPF + código ocupação no perfil.
- [ ] Paciente pode ter CPF + consentimento opcional na ficha.
- [ ] Receitas INCOME mostram badge fiscal (Pendente / Pronto / Exportado).
- [ ] Export CSV válido conforme layout RFB (teste unitário com linha exemplo da FAQ).
- [ ] Lote respeita limite 1000 linhas e mesmo ano-calendário.
- [ ] Transação alterada após export mostra aviso «Reexportar recomendado».
- [ ] Banner deixa claro: Recibo PDF ≠ Receita Saúde.
- [ ] Regime PJ vê pré-visualização JSON sem emissão.
- [ ] Rate limit na exportação; ACL por `professionalUserId`.
- [ ] Nenhum CPF em logs.

---

## 11. Estimativa de esforço

| Tarefa | Horas |
|--------|-------|
| Schema + migração | 4–6 |
| Lib CSV + validação + testes | 12–16 |
| Actions + rate limit | 6–8 |
| UI perfil + paciente + financeiro | 16–24 |
| Copy legal + QA manual Carnê-Leão | 4–8 |
| **Total** | **42–62 h (~1–1,5 sprint)** |

---

## 12. Métricas pós-lançamento

- % utilizadores com `fiscalRegime` definido.
- % receitas INCOME com status READY vs PENDING.
- Nº exports CSV / mês.
- Taxa de erro reportada na importação Carnê-Leão (feedback in-app opcional).

---

## 13. Ponte para Fase 1 (NFS-e PJ)

Campos já previstos nesta fase (`professionalCnpj`, regime PJ) alimentam integração com provedor (ver comparativo Focus vs Notaas). A Fase 1 adiciona `FiscalDocument`, webhook e certificado A1 — **sem breaking change** no CSV Receita Saúde.
