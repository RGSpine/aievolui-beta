# Smoke test PWA — Fase 1

Checklist manual para fechar a Fase 1 PWA em **produção** (`https://www.aievolui.com.br`).

> O banner de instalação **não aparece** em `npm run dev`. Use produção ou `npm run pwa:test` (porta 3001).

## Pré-requisitos

- Conta de teste com plano ativo (Starter ou superior para áudio)
- Android: Chrome estável
- iOS: Safari (não Chrome/Firefox — instalação só via Share → Add to Home Screen)
- Opcional desktop: Chrome/Edge com barra de endereço

## Resetar o banner (se já foi fechado)

No DevTools → Console:

```js
localStorage.removeItem("aievolui-pwa-install-dismissed-at");
location.reload();
```

Ou aguardar 14 dias (TTL em `src/lib/pwa-install.ts`).

---

## 1. Android (Chrome)

| # | Passo | Esperado |
|---|--------|----------|
| 1 | Abrir `https://www.aievolui.com.br/dashboard` logado | Banner fixo na parte inferior |
| 2 | Verificar ícone no banner | Logo AI.Evolui (não genérico) |
| 3 | Tocar **Baixar app** | Diálogo nativo “Instalar app” / “Adicionar à tela inicial” |
| 4 | Aceitar instalação | Ícone na gaveta / home screen |
| 5 | Abrir pelo ícone instalado | Modo standalone, sem barra do Chrome |
| 6 | Nova evolução → gravar ~10s → parar | Áudio enviado; evolução gerada |
| 7 | Agenda → gravar marcação (se Starter+) | Marcação criada sem conflito |
| 8 | Gerar PDF (documento clínico) | Download/abertura do PDF |

**Rich Install UI (opcional):** após deploy com screenshots no manifest, o diálogo nativo pode exibir previews verticais da gravação/dashboard.

---

## 2. iOS (Safari)

| # | Passo | Esperado |
|---|--------|----------|
| 1 | Abrir dashboard logado no Safari | Banner inferior |
| 2 | Tocar **Baixar app** | Modal com 3 passos (Compartilhar → Add to Home Screen) |
| 3 | Seguir passos e adicionar à tela inicial | Ícone AI.Evolui |
| 4 | Abrir pelo ícone | Tela cheia (standalone) |
| 5 | Nova evolução → gravar → parar | Sem travamento; MIME `audio/mp4` aceito |
| 6 | Exportar/baixar PDF de evolução ou documento | Blob download (não data URI) |
| 7 | Link **Como instalar** no banner | `/como-baixar-app#ios` |

---

## 3. Desktop (Chrome / Edge)

| # | Passo | Esperado |
|---|--------|----------|
| 1 | Dashboard logado | Banner ou ícone ⊕ na barra de endereço |
| 2 | Instalar | App abre em janela própria |
| 3 | Login persiste | Sessão cookie mantida |

---

## 4. Touch targets (mobile)

Em dispositivo real ou DevTools → device + `(pointer: coarse)`:

- Botões **Baixar app**, **Como instalar** e ✕ do banner ≥ 44px de altura
- Controles de gravação (Pausar / Interromper / Continuar) ≥ 44px
- **Cancelar processamento** durante IA ≥ 44px

---

## 5. Regenerar assets PWA

```bash
npm run pwa:icons        # ícones 192/512/maskable/apple
npm run pwa:screenshots  # screenshots do manifest (1080×1920 + 1280×720)
```

Após alterar `manifest.webmanifest` ou `sw.js`, fazer deploy. O SW usa cache `aievolui-static-v4` — usuários antigos recebem activate na próxima visita.

---

## Critério de “Fase 1 fechada”

- [ ] Android: instalação nativa + fluxo clínico básico OK
- [ ] iOS: guia modal + Add to Home Screen + áudio/PDF OK
- [ ] Screenshots no manifest deployados
- [ ] Banner não quebra sessão em produção
- [ ] Smoke test assinado (data + dispositivos) abaixo

### Registro de validação

| Data | Testador | Android | iOS | Desktop | Notas |
|------|----------|---------|-----|---------|-------|
| | | ☐ | ☐ | ☐ | |
