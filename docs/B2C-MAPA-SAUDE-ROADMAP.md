# B2C — Mapa de Saúde: roadmap

Escopo PWA/web. Sem WhatsApp neste lançamento.

## Já na base
- Models: `HealthProfile`, `ClinicalSummary`, `HealthTask` (+ `ScheduleSlot` B2C)
- Rotas: `/mapa-saude` (dashboard paciente), `/vitrine`, `/buscar`, `/reservar`, `/cadastro-paciente`
- Yield: vitrine com `yieldActive` e booking → mapa

## Em andamento / entregue na base de produto

### A. Conta e onboarding do paciente — feito (MVP)
1. Cadastro com nome, e-mail, senha, telefone e data de nascimento.
2. Login paciente → `/mapa-saude` (não cria `User` B2B).
3. `HealthProfile` primário criado automaticamente; completar perfil no mapa se faltar telefone/DOB.
4. Dependentes: UI para criar/alternar `HealthProfile` (cookie `aievolui_b2c_hp`); intake/chat/tarefas no perfil ativo.

### B/C. Captação + assistente — feito (MVP)
- `POST /api/b2c/health-intake` (áudio consulta / exame OCR) → `ClinicalSummary` + `HealthTask`
- `POST /api/b2c/health-chat` — assistente 1:1 (`PatientHealthChatSession`)
- UI em `/mapa-saude` (intake, tarefas, resumos, chat, vitrine)

## Adequação cuidado familiar (em curso)

Plano: `docs/PLANO-ADEQUACAO-CUIDADO-FAMILIAR.md` (estrutura genérica; foco atual gestação/0–6 sem fechar o produto).

### Fase 1 — entregue / em código
- `HealthProfile.careContext` (ciclo de vida: pregnancy | postpartum | infant | child | adult | other)
- R2 modular (geral + obstétrico + pediátrico) em `orchestrator-risk.ts`
- `HealthTaskType`: + `VACCINE`, `SCREENING`, `CARE_MILESTONE`, `CUSTOM`
- Contexto de ciclo de vida no chat assessor, manager e intake
- UI em Meu perfil: ciclo de vida + DUM/DPP/semanas/parto

### Próximas fases (plano)
2. Cronograma (`CareScheduleItem` + vacinas/marcos/pré-natal como providers)
3. Família multi-conta (`HealthProfileMember`)
4. Check-in por lifeStage, mobile, consentimento menor
5. WhatsApp / afiliados depois

## Próximo (iteração)

### Polimento
- Nome próprio do assistente B2C
- Remover conta de teste / confirmação de e-mail mais amigável no cadastro paciente
- Esconder “Criar conta / Entrar” no header quando já autenticado

### B. Funções “espelho” do profissional, ótica paciente
| B2B (profissional) | B2C (paciente) |
|--------------------|----------------|
| Gravar evolução / sessão | Gravar fala do profissional no atendimento |
| Pasta de exames (PRO) | Upload de exames → IA interpreta |
| Resumo clínico na ficha | `ClinicalSummary` em linguagem coloquial |
| Action items / retornos | `HealthTask` (medicação, exame, retorno, etc.) |
| Ester multi-paciente | Assistente **só** sobre a saúde dele |

### C. Assistente IA (análogo à Ester, escopo 1:1)
- Uma thread (ou uma por `HealthProfile`), sem lista de pacientes.
- Contexto: resumos, tarefas, exames e histórico **do próprio perfil**.
- Armazenamento menor que o chat clínico B2B (sem portfolio multi-paciente).
- Reusar padrões de segurança: Zod, sanitize, rate limit, Prisma server-side, sem REST clínico no client.

## Restrições
- Isolamento de rota: shell `(b2c)` independente de `(b2b)/dashboard`.
- LGPD: dados clínicos do paciente B2C só via Server Actions autenticadas.
- Não misturar sessão profissional com sessão paciente no mesmo chrome.
