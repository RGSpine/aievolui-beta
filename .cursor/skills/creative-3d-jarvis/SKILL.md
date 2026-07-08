---
name: creative-3d-jarvis
description: >-
  WebGL / R3F — componentes 3D estilo "IA viva" (Jarvis) para AI.Evolui.
  Stack: Three.js, @react-three/fiber, @react-three/drei, GLSL custom, Motion (DOM).
  Usar ao criar botões ou indicadores visuais 3D interativos (ex.: gravação, estados de IA).
  NÃO usar em fluxos clínicos críticos sem fallback. Gatilhos: Jarvis, R3F, WebGL, shader,
  creative-3d, botão 3D, orbe IA.
---

# Creative 3D — Jarvis (R3F + GLSL)

## Stack instalada

| Pacote | Uso |
|--------|-----|
| `three` | WebGL / malhas / materiais |
| `@react-three/fiber` | [R3F](https://github.com/pmndrs/react-three-fiber) — React renderer |
| `@react-three/drei` | [drei](https://github.com/pmndrs/drei) — helpers (`Float`, etc.) |
| `motion` | Animação 2D na UI (botão, fallback, estados) |

**Motion 3D DOM (CSS):** skill `motion-3d` — sem WebGL.

**framer-motion-3d:** pacote legado; neste projeto o bridge é **Motion v12 + `useFrame` no mesh** (ver `JarvisOrbButton`).

## Estrutura de arquivos

```
src/components/creative-3d/
  index.ts                    # exports públicos
  types.ts
  shaders/jarvis-orb.shaders.ts
  meshes/JarvisOrbMesh.tsx
  canvas/JarvisCanvasShell.tsx
  canvas/JarvisCanvasLazy.tsx   # dynamic ssr:false
  fallback/JarvisOrbFallback.tsx
  interactive/JarvisOrbButton.tsx

src/lib/creative-3d/
  useCreative3dCapability.ts  # WebGL vs fallback
  palette.ts
```

## Performance (obrigatório)

1. **Lazy load** — sempre `JarvisCanvasLazy` ou `dynamic(..., { ssr: false })`
2. **DPR cap** — `dpr={[1, 1.75]}` no Canvas
3. **Geometria** — icosahedron `detail={4}`; não aumentar sem necessidade
4. **Sem HDR Environment** em widgets pequenos (peso de rede)
5. **Gate** — `useCreative3dCapability()` → fallback se:
   - `prefers-reduced-motion`
   - sem WebGL
   - `saveData` / `deviceMemory < 4` / poucos cores
6. **Dispose** — ao desmontar cenas grandes, chamar `geometry.dispose()` / `material.dispose()`
7. **Um Canvas por widget** — não aninhar múltiplos renderers na mesma área

## Estados visuais (`JarvisVisualState`)

`idle` | `hover` | `active` | `listening` | `processing` | `success` | `error` | `disabled`

Mapear estados de negócio (gravando, transcrevendo, etc.) para estes valores no componente pai.

## Uso mínimo

```tsx
import { JarvisOrbButton } from "@/components/creative-3d";

<JarvisOrbButton
  state="listening"
  aria-label="Gravar evolução"
  onClick={startRecording}
  size={256}
/>
```

## Onde NÃO usar WebGL (Clinical Calm)

- Revisão de evolução, modais de confirmação clínica, pagamento, auth
- Preferir `JarvisOrbFallback` ou Motion 2D (`motion-3d` skill)
- Landing / marketing / hub: permitido com gate

## Próximos passos (comandos do usuário)

Ao integrar em telas reais:

1. Importar só o componente isolado (`JarvisOrbButton` ou novo mesh)
2. Manter `aria-label` e `disabled` corretos
3. Testar com `setCreative3dForceFallback(true)` no console para validar fallback
4. Não bloquear thread principal — lógica pesada fora do `useFrame`
