# Fase 3 — Desktop “Cowork MCP”

Objetivo: app desktop leve que conecta o **MCP do usuário** (Claude Desktop, Cursor, etc.) aos dados clínicos via **`/api/v1`**, sem expor secrets em texto plano.

> **Ordem:** iniciar após **Fase 2 beta** estável — mobile valida Bearer auth e API em produção.

## Princípios

1. Auth Bearer Supabase (mesmo fluxo mobile)
2. MCP roda **localmente** — a plataforma não hospeda o servidor MCP do usuário
3. Chaves LLM do usuário → **OS Keychain** (macOS Keychain, Windows Credential Manager, libsecret Linux)
4. Online-first; sem sync offline clínico na v1

## Stack sugerida

| Camada | Opção | Motivo |
|--------|-------|--------|
| Shell UI | **Tauri 2** | Binário pequeno, Rust backend, WebView |
| Auth | Supabase PKCE ou device code | Reutilizar projeto existente |
| MCP | Servidor Node local ou bridge Tauri | Expõe tools para Claude/Cursor |
| API | `https://www.aievolui.com.br/api/v1` | Mesma camada mobile |

Alternativa: Electron se time preferir ecossistema JS puro (trade-off: tamanho do bundle).

## Arquitetura

```
┌──────────────────┐     stdio/SSE      ┌─────────────────┐
│ Claude Desktop   │ ◄────────────────► │ MCP local       │
│ / Cursor         │                    │ (tools AI.Evolui)│
└──────────────────┘                    └────────┬────────┘
                                                 │ HTTPS Bearer
                                                 ▼
                                        ┌─────────────────┐
                                        │ /api/v1         │
                                        └─────────────────┘
```

## Tools MCP (v1 mínimo)

| Tool | API | Descrição |
|------|-----|-----------|
| `list_patients` | GET `/patients` | Lista pacientes do profissional |
| `get_agenda` | GET `/agenda/appointments` | Marcações no intervalo |
| `create_appointment` | POST `/agenda/appointments` | Nova marcação (PRO) |
| `get_me` | GET `/me` | Plano e limites |

**Não incluir na v1:** escrita livre em evoluções sem confirmação explícita; export em massa.

## Milestones

### 3.0 — Spike (1 semana)

- [ ] POC Tauri: login + `GET /api/v1/me` + lista pacientes
- [ ] Armazenar refresh token no keychain
- [ ] Documentar instalação MCP no Claude Desktop (`claude_desktop_config.json`)

### 3.1 — MCP server (2 semanas)

- [ ] Pacote `@aievolui/mcp-server` (stdio)
- [ ] Tools read-only + agenda write com confirmação
- [ ] Rate limit respeitado (headers 429 da API)

### 3.2 — Distribuição (2 semanas)

- [ ] Assinatura de código (macOS notarization, Windows Authenticode)
- [ ] Auto-update (Tauri updater ou GitHub Releases)
- [ ] Landing `/desktop` + download

### 3.3 — Proxy LLM opcional (fase posterior)

- [ ] Plataforma repassa tokens Gemini/DeepSeek conforme plano
- [ ] Auditoria de uso por `userId`

## Segurança

- Sandbox de plugins MCP — whitelist de rotas
- Log de auditoria: tool invocada + `userId` + timestamp (sem conteúdo clínico)
- CSP irrelevante (native); validar TLS pinning opcional em v2

## Critério “Fase 3 alpha”

- [ ] Usuário instala desktop app + configura MCP no Claude
- [ ] `list_patients` e `get_agenda` funcionam com conta real
- [ ] Tokens nunca aparecem em logs ou arquivos plain text
