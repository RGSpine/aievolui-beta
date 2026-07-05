---
name: motion-3d
description: >-
  Motion 3D (CSS transforms) alinhado ao Clinical Calm para AI.Evolui.
  Usar ao remodelar landing/onboarding, cards interativos, carrossel horizontal,
  CTAs com profundidade ou elementos hero específicos. Presets em
  src/design/motion-presets.ts. Gatilhos: Motion 3D, perspective, rotateY,
  card tilt, carrossel landing, remodelação onboarding, preserve-3d.
---

# Motion 3D — Clinical Calm (AI.Evolui)

Skill complementar a `clinical-calm-design`. Usa [Motion](https://motion.dev/) com **transforms CSS 3D** (`perspective`, `rotateX/Y`, `z`, `transformStyle: preserve-3d`) — **sem Three.js/WebGL** na web.

## Quando usar

| Contexto | 3D permitido | Intensidade |
|----------|--------------|-------------|
| Landing / onboarding (`/`) | Sim | Média — profundidade e narrativa |
| Planos públicos, como-baixar-app | Sim | Baixa — tilt em cards |
| Dashboard hub, cards informativos | Sim | Baixa — hover tilt ≤6° |
| Nova evolução, gravação, revisão clínica | **Não** | Proibido — manter 2D ≤400ms |
| Modais críticos, auth, pagamento | **Não** | Apenas fade/slide 2D |

## Princípios Clinical Calm + 3D

1. **Profundidade sutil** — `perspective: 1000–1400px`, rotações **≤12°** (ideal ≤8°)
2. **Duração** — landing/onboarding: **≤480ms**; fluxos clínicos: **≤400ms** ou sem 3D
3. **Reduced motion** — sempre `useReducedMotion()` → presets `*Reduced*` (2D equivalente)
4. **Tokens** — sombras via `--shadow-elevation-*`; cores via `--primary`, `--clinical`
5. **Performance** — animar só `transform` e `opacity`; evitar `filter`/`box-shadow` animados
6. **Mobile/PWA** — preferir `rotateY` leve no carrossel; evitar hover-only (usar tap/scroll)

## Arquivos de referência

| Arquivo | Papel |
|---------|-------|
| `src/design/motion-presets.ts` | Presets 3D exportados |
| `src/lib/use-reduced-motion.ts` | Gate HIG/WCAG |
| `src/components/landing/HomeLandingHorizontalShell.tsx` | Motor do carrossel |
| `src/components/landing/LandingHorizontalSlide.tsx` | Wrapper de painel |
| `src/components/landing/home-landing-panels.ts` | IDs dos 9 painéis |
| `.cursor/skills/clinical-calm-design/SKILL.md` | Regras base de Motion |

## Presets disponíveis (`motion-presets.ts`)

### Infraestrutura

- `clinical3DPerspective` — valor numérico (1200)
- `clinical3DSceneStyle` — `{ perspective, transformStyle: "preserve-3d" }` para o container pai
- `clinical3DPanelTransition` — easing landing (0.36s)
- `clinical3DSpring` — spring suave para tilt/hover

### Landing / carrossel

- `landingPanel3DVariants` — estados `inactive` / `active` / `peekNext` / `peekPrev`
- `landingPanel3DReducedVariants` — fallback 2D (opacity + x)
- `landingPanel3DContentVariants` — stagger interno do painel ativo
- `heroAccent3DVariants` — destaque do bloco “IA” (float sutil)

### Cards e CTAs

- `cardTiltVariants` — repouso / hover / tap (dashboard e landing)
- `cardFlipVariants` — frente/verso (ex.: painel antes-depois)
- `ctaDepthVariants` — idle / hover / tap com `z` + `scale`
- `featureCard3DVariants` — galeria funcionalidades (entrada com rotateX leve)

## Padrão de implementação

### 1. Container com perspectiva (pai)

```tsx
import { motion } from "motion/react";
import { clinical3DSceneStyle } from "@/design/motion-presets";

<motion.div style={clinical3DSceneStyle} className="h-dvh w-full">
  {/* filhos com rotateY / z */}
</motion.div>
```

### 2. Escolher preset + reduced motion

```tsx
import {
  landingPanel3DVariants,
  landingPanel3DReducedVariants,
} from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const reduced = useReducedMotion();
const variants = reduced ? landingPanel3DReducedVariants : landingPanel3DVariants;

<motion.div variants={variants} animate={isActive ? "active" : "inactive"} />
```

### 3. Card com tilt (pointer fine — desktop)

```tsx
<motion.div
  variants={cardTiltVariants}
  initial="rest"
  whileHover="hover"
  whileTap="tap"
  style={{ transformStyle: "preserve-3d" }}
/>
```

No mobile, usar `whileTap` apenas ou animação ligada ao scroll (`useInView`).

## Prova de conceito — carrossel landing (como seria)

**Estado atual:** scroll nativo horizontal (`snap-x`) + cada painel anima entrada 2D (`landingSlideVariants`) quando `isActive`.

**POC 3D proposta (não implementada — usar na remodelação):**

```
┌──────────────── HomeLandingHorizontalShell ────────────────┐
│  perspective: 1200px (clinical3DSceneStyle no scrollRef)   │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐                       │
│  │ painel  │ │ ATIVO   │ │ painel  │  ← snap scroll        │
│  │ rotateY │ │ rotateY0│ │ rotateY │                       │
│  │  +8°    │ │  z:0    │ │  -8°    │                       │
│  │  z:-40  │ │ scale 1 │ │  z:-40  │                       │
│  └─────────┘ └─────────┘ └─────────┘                       │
└────────────────────────────────────────────────────────────┘
```

### Passos técnicos

1. **`HomeLandingHorizontalShell`**
   - Aplicar `clinical3DSceneStyle` no `div` com `ref={scrollRef}`.
   - Manter scroll/snap/wheel/touch existentes.

2. **`LandingHorizontalSlide`**
   - Receber `panelIndex` e `activeIndex` (via context ou cloneElement).
   - Calcular estado: `active` | `peekPrev` | `peekNext` | `inactive`.
   - Trocar `landingSlideVariants` → `landingPanel3DVariants` (ou reduced).

3. **Scroll-linked (opcional, fase 2)**
   - `useScroll` + `useTransform` no Motion para interpolar `rotateY` entre painéis durante o gesto (mais fluido que só snap).
   - Cuidado com performance no mobile — limitar a painéis visíveis ±1.

4. **Elementos específicos por painel (remodelação de conteúdo)**

   | Painel | Elemento 3D sugerido | Preset |
   |--------|----------------------|--------|
   | `inicio` | “IA” flutuando com profundidade | `heroAccent3DVariants` |
   | `beneficios` | Mockup + vídeo 9:16 (`PhoneDeviceMockup`); POC 3D: tilt leve no mockup | `cardTiltVariants` |
   | `como-funciona` | 3 passos em “degraus” z (-20, 0, +20) | `landingPanel3DContentVariants` |
   | `antes-depois` | Card “Com AI.Evolui” flip/reveal | `cardFlipVariants` |
   | `funcionalidades` | Grid com entrada rotateX | `featureCard3DVariants` |
   | `cta` | Botões primários com depth | `ctaDepthVariants` |

5. **Fallback**
   - `prefers-reduced-motion` → `landingPanel3DReducedVariants` (comportamento atual).
   - `disableMotion` no painel `inicio` se LCP for crítico.

### O que NÃO mudar na POC

- Estrutura dos 9 painéis e IDs em `home-landing-panels.ts`
- Scroll vertical mobile nos painéis densos
- Setas `<` `>` e dots
- SEO: hero server-rendered em `HomeLandingHero`

## Checklist pré-entrega (Motion 3D)

- [ ] `useReducedMotion()` ou preset `*Reduced*` aplicado
- [ ] Rotação ≤12°, perspectiva ≥1000px
- [ ] Sem 3D em gravação/processamento/revisão clínica
- [ ] Apenas `transform` + `opacity` animados
- [ ] Touch ≥44px preservado (tilt não encolhe alvos)
- [ ] Teste mobile browser + PWA (gesto horizontal + scroll vertical)

## Comando do usuário — POC 3D no carrossel

Quando o usuário enviar **`instale a POC 3D`**, aplicar `landingPanel3DVariants` no carrossel conforme seção “Prova de conceito” acima. Até lá, priorizar remodelação de conteúdo (ex.: painel `beneficios` com `PhoneDeviceMockup` + vídeo 9:16).

## Relacionado

- Base: `.cursor/skills/clinical-calm-design/SKILL.md`
- Motion docs: https://motion.dev/docs/react-quick-start
- Transform 3D: https://motion.dev/docs/react-motion-value#transform
