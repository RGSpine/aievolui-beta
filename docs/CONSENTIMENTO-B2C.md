# Consentimento B2C — dados sensíveis (LGPD art. 11, I)

> **Status:** implementado. Migração `20261119200000_patient_consent` + código.

## Por que existe

No fluxo **B2B** o profissional é controlador e a base legal é a tutela da saúde
(art. 11, II, "f"). No fluxo **B2C** o paciente se cadastra sozinho: a AI.Evolui é
**controladora** de dado sensível, e o art. 11 só permite o tratamento com
consentimento *específico e destacado* ou nas hipóteses de tutela da saúde — que
exigem profissional/serviço de saúde, não uma plataforma de consumo.

Sem consentimento próprio, o fluxo B2C não tem base legal suficiente.

## As três camadas

### 1. Registro imutável — `PatientConsent`

Schema em `prisma/schema.prisma`, regras de leitura em `src/lib/b2c/consent.ts`.

- **Append-only**: revogar grava `revokedAt`; conceder de novo cria outra linha.
  A prova é "quem consentiu, quando, sob qual versão do texto".
- **Versionado**: `documentVersion` (`b2c-saude-v1`). Mudou qualquer texto de
  `CONSENT_TEXTS`, incrementa a versão — quem consentiu antes volta a ser
  questionado, porque consentiu sobre outro texto.
- **Contexto técnico**: IP e User-Agent da manifestação.
- **Art. 14 (menor)**: campo `guardianNote` registra o responsável quando o
  perfil é de menor de 18.

### 2. UI bloqueante — `src/components/b2c/ConsentGate.tsx`

Um bloco por finalidade, checkbox nunca pré-marcado, `mode="blocking"` esconde a
área de saúde enquanto a finalidade obrigatória estiver pendente.

### 3. Server Action — `src/app/actions/consent.ts`

`getMyConsentState` / `grantMyConsent` / `revokeMyConsent`. Zod na entrada;
o cliente envia a `documentVersion` que **viu** — se não bater com a vigente, o
consentimento é recusado (consentir sobre texto diferente do exibido não é
consentimento informado).

## Onde o dado sensível é barrado

| Entrada | Arquivo | Finalidades exigidas |
|---|---|---|
| Intake de áudio de consulta (chunks) | `src/app/api/b2c/health-intake/chunk/route.ts` | `HEALTH_RECORD` + `AI_PROCESSING` |

A checagem roda **no início** (barra antes de receber 20 MB) e **de novo antes do
`processHealthIntake`** — o consentimento pode ser revogado durante o upload.

Regra canônica em `src/lib/b2c/consent-rules.ts` (`INTAKE_CONSENT_PURPOSES`),
testada em `consent-rules.test.ts`.

> **Pendente:** os demais pontos de gravação clínica B2C (diário, checagens
> diárias, tarefas) ainda não chamam `missingIntakeConsents`. O bloqueio do UI
> cobre o caminho normal, mas a defesa em profundidade do servidor só está no
> intake. Plano: adicionar a checagem em cada action que grava dado de saúde.

## Decisão de revogação

Revogar interrompe o tratamento **futuro**. Os dados clínicos já guardados
permanecem: a guarda de prontuário é obrigação legal (art. 16, I), e apagar
registro clínico por conta própria criaria risco maior que o de mantê-lo.

- `AI_PROCESSING` e `SHARE_PROFESSIONAL` → revogáveis.
- `HEALTH_RECORD` → **não** revogável; a UI orienta excluir os dados ou a conta
  (art. 18, VI).

## Como testar

```bash
node --import tsx --test src/lib/b2c/consent-rules.test.ts
```
