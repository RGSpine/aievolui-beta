---
name: clinical-calm-design
description: >-
  Linguagem de design Clinical Calm (HIG-first) para AI.Evolui: tokens, layout,
  Motion, acessibilidade clínica e auditoria UI/UX Pro Max. Usar ao criar ou
  revisar UI web/mobile, cores, animações, dashboard, evolução, chat clínico,
  landing ou tokens em src/design/*. Gatilhos: Clinical Calm, design system,
  HIG, tokens, Motion, UI audit, alta legibilidade, tema consultório.
---

# Clinical Calm — Design Intelligence (AI.Evolui)

Skill derivada do [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) com regras fixas para profissionais de saúde brasileiros.

## Persona

Profissional de saúde brasileiro (médico, dentista, fisioterapeuta, psicólogo, etc.) que:

- Usa celular (iPhone/Android) e web (PWA/desktop) entre consultas
- Precisa de **clareza**, **baixa fadiga visual** e **confiança** (LGPD/clínico)
- Valora fluidez sem distração durante gravação de evolução

## Paleta Clinical Calm

| Token | Light | Dark | Uso |
|-------|-------|------|-----|
| `--primary` | `#1d6fb8` | `#3b82f6` | CTAs, nav ativa |
| `--clinical` / `--accent` | `#0d9488` | `#14b8a6` | IA, processamento |
| `--background` | `#f8fafc` | `#0c1222` | Superfície base |
| `--success` | `#059669` | `#10b981` | Evolução salva |
| `--warning` | `#d97706` | `#f59e0b` | Limites de plano |
| `--destructive` | `#dc2626` | `#ef4444` | Erros/exclusão |

**Fonte:** `src/design/tokens.css`, `src/design/tokens.ts`, `apps/mobile/lib/design-tokens.ts`

## Regras HIG (obrigatórias)

1. **Touch ≥44px** — `.min-touch`, `min-h-[2.75rem]`, `clinicalCalmTouch.minSizePx` no mobile
2. **Safe-area** — `safe-area-pt`, `safe-area-pb`, `env(safe-area-inset-*)`
3. **Grouped lists** — `.clinical-grouped`, cards com `border-border` + elevação leve
4. **Tipografia** — Geist; modo **Alta legibilidade** via `data-legibility="high"`
5. **Tema automático consultório** — claro 7h–19h BRT (`theme: auto`)

## Regras Material 3 / Fluent (seletivas)

- Elevação em 3 níveis (`--shadow-elevation-1..3`), não mais
- Sidebar desktop ≥1024px (`DashboardDesktopSidebar`)
- Densidade moderada em telas largas (Windows/macOS)

## Motion ([motion.dev](https://motion.dev/))

- Presets: `src/design/motion-presets.ts`
- **3D (landing/cards):** `.cursor/skills/motion-3d/SKILL.md` — `landingPanel3DVariants`, `cardTiltVariants`, etc.
- Fluxo evolução: `EvolutionStateTransition`, `RecordMicButton`
- **Proibição:** animações **>400ms** em gravação / processamento / revisão
- Sempre usar `useReducedMotion()` ou `@media (prefers-reduced-motion: reduce)`

## Proibições

- Sombras em 4+ camadas ou inset skeuomórfico pesado
- Cores Tailwind raw (`blue-600`, `slate-800`) em código **novo** — usar tokens semânticos
- Animações decorativas >400ms em fluxos clínicos críticos
- Emojis como ícones de navegação (Lucide / Ionicons apenas)

## UI/UX Pro Max — como usar

1. Skill base instalada em `.cursor/skills/` (design, design-system, ui-styling, brand, slides)
2. Para novas telas, consultar regras Pro Max de **Healthcare / Medical Clinic**
3. Rodar checklist Pro Max antes de entregar UI

## Auditoria Pro Max — páginas críticas (baseline 2026-06)

### `/dashboard` (hub)

| Critério | Status | Ação |
|----------|--------|------|
| Tokens semânticos | OK | Migrado em 2026-06-28 |
| Touch 44px | OK | CTAs principais |
| Sidebar desktop | OK | `DashboardDesktopSidebar` |
| Motion | Baixo | Hover cards — opcional |
| Contraste light | OK | Tema auto consultório |

### `/dashboard/new-evolution`

| Critério | Status | Ação |
|----------|--------|------|
| Fluxo crítico Motion | OK | `EvolutionStateTransition`, `RecordMicButton` |
| Duração animação | OK | ≤400ms painéis |
| reduced-motion | OK | `useReducedMotion` no loader |
| Cores raw | OK | Alertas warning/success via tokens |
| Foco gravação | OK | CTA mic central |

### `/dashboard/patients/[id]`

| Critério | Status | Ação |
|----------|--------|------|
| Grouped sections | OK | `.clinical-grouped` tabs + painel |
| Densidade | OK | Cards com elevação leve |
| Tokens | OK | Migrado em 2026-06-28 |

### `/dashboard/clinical-chat` (Ester — agente clínica de pesquisa)

| Critério | Status | Ação |
|----------|--------|------|
| Input estilo iMessage | OK | `PatientChatInput` |
| Safe-area input | OK | `PatientChatInput` |
| Motion typing | OK | `ChatTypingIndicator` (spring) |

### `/` (landing)

| Critério | Status | Ação |
|----------|--------|------|
| Hero conversão | OK | CTAs grandes |
| Tokens | OK | Gradientes primary/muted migrados |
| Trust healthcare | OK | Secção segurança LGPD |

## Checklist pré-entrega (Clinical Calm)

- [x] Cores via tokens CSS (`bg-primary`, `text-muted-foreground`, etc.) — páginas críticas
- [x] Touch targets ≥44px em controles primários
- [x] `prefers-reduced-motion` respeitado
- [x] Safe-area em headers/footers mobile
- [x] Animações críticas ≤400ms
- [x] Contraste WCAG AA em light mode (tema auto)
- [x] Focus ring visível (`focus-visible:ring-ring`)

## Arquivos de referência

- Guia: `src/design/clinical-calm.md`
- Tokens: `src/design/tokens.css`, `src/design/tokens.ts`
- Motion: `src/design/motion-presets.ts`
- Motion 3D: `.cursor/skills/motion-3d/SKILL.md`
- Tema: `src/lib/clinical-theme.ts`, `src/components/theme/ClinicalThemeSync.tsx`
- Componentes: `src/components/ui/button.tsx`, `card.tsx`, `ThemeToggle.tsx`

## Componentes compartilhados do dashboard (2026-06-28)

Migrados para tokens Clinical Calm em `src/components/dashboard/**`:

- `VisualProgress`, `PlanUsageNearLimitBanner`, `PatientExamFolder`, `PatientEvolutionArtifacts`
- `EvolutionArtifactsReviewEditor`, `EvolutionEnrichmentTools`, `ClinicalInsights`
- `Agenda*` (cards, calendar, intake, reports, finance FAB, media upload)
- `finances/*` (register, catalog, agent, fiscal export, period report)
- `clinical-chat/*` (thread, sidebar, input, citations, typing indicator)
- UI auxiliar: `Sidebar.tsx`, `PageHeader.tsx`, `ShareButton.tsx`, `DashboardPagesMenu.tsx`

**Regra:** código novo nestes módulos usa apenas tokens semânticos (`primary`, `clinical`, `muted`, `border`, etc.).

## Planos, PWA e Premium (2026-06-28)

Migrados para tokens Clinical Calm:

- `src/components/planos/**` — toggles, cards públicos, CTAs, white-label hook, ações de assinatura
- `src/components/pwa/**` — banner de instalação, prompt push, modal guia
- `src/components/premium/**` — upsell screen, teaser cards

**Padrões:** CTAs com `bg-primary` + `text-primary-foreground`; PRO com `success`; IA/notificações com `clinical`; alertas dev com `warning`.

## Upgrade, gates e admin (2026-06-28)

- `UpgradeModal`, `ProFeatureGate`, `PlanLimitUpgradeModal` (via modal)
- `src/components/install-app/**` — tutoriais de instalação
- `src/components/admin/**` + `src/app/admin/**` — painel administrativo e CRM

## Auth e varredura global (2026-06-28)

- `src/app/(auth)/**` — formulários simplificados (Input sem overrides), CTAs `primary`/`clinical`
- `components/ui/**` — já em tokens (Button, Card, Input, ThemeToggle)
- Landing principal migrada; `baseline-original/` espelhada para referência histórica
- Varredura em `src/app/**` e `src/components/**` — cores raw substituídas por tokens semânticos

## Gráficos e QA pós-migração (2026-06-28)

- `src/lib/chart-colors.ts` — `getClinicalCalmChartColors(isDark)` para Recharts
- Aplicado em: `stats`, `patients/[id]`, `ClinicalInsights`, `VisualProgress`
- QA: classe malformada `border-primary/30/90` corrigida na landing; controles de mídia em new-evolution → `bg-card text-foreground`

## Mobile agenda/patients (2026-06-28)

- `apps/mobile/**` — telas e componentes via `useMobileTheme()` + `useThemedStyles()` (sync claro/escuro do sistema)
- Hooks: `apps/mobile/lib/use-mobile-theme.ts`, `use-themed-styles.ts`
- Token `warning` no espelho mobile; touch ≥44px (`clinicalCalmTouch`)

## P1–P3 concluído (2026-06-28)

### P1 — QA + gráficos
- [x] Zero classes Tailwind raw em `src/**`
- [x] `VisualProgressUPlotMetricPanel` → `getClinicalCalmChartColors`
- [x] QA: landing, new-evolution, auth — sem `text-black`/`bg-white` quebrados nas páginas críticas

### P2 — Mobile
- [x] App Expo completo com tema dinâmico (não mais fixo dark)
- [x] Tab bar + header seguem `useMobileTheme`

### P3 — Motion + auditoria estendida
- [x] `ClinicalCalmModal` — base reutilizável (center + bottom sheet)
- [x] Modais animados: `UpgradeModal`, `PlanLimitUpgradeModal`, `PwaInstallGuideModal`, `AgendaEditAppointmentModal`
- [x] `DashboardHubStagger` — cards do hub com stagger leve
- [x] Auditoria Pro Max estendida (ver tabelas abaixo)

## Auditoria Pro Max — páginas secundárias (2026-06-28)

### `/dashboard/stats` e `/dashboard/planos`

| Critério | Status |
|----------|--------|
| Tokens semânticos | OK |
| Gráficos Recharts/uPlot | OK — `chart-colors.ts` |
| Densidade desktop | OK |
| Touch mobile (PWA) | OK |

### `/dashboard/suporte` e `(auth)/*`

| Critério | Status |
|----------|--------|
| Tokens | OK |
| Formulários acessíveis | OK — Input/Label padrão |
| Contraste alertas | OK — warning/destructive |

### `/admin` e mobile Expo

| Critério | Status |
|----------|--------|
| Tokens admin CRM | OK |
| Mobile Clinical Calm | OK — tema sistema |
| Touch ≥44px mobile | OK |
