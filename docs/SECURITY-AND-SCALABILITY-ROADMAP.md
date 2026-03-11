# Próximos passos: Segurança e escalabilidade — AI.Evolui

Roadmap priorizado para um SaaS multi-tenant com dados de saúde (LGPD/HIPAA), pensando em crescimento e resiliência.

---

## 1. Segurança

### 1.1 Autenticação e sessão
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **Refresh de token** | Garantir que o Supabase refresh token rode no proxy/middleware em toda requisição protegida | Evita sessão “mortas” e reduz “Usuário não autenticado” em produção |
| **Sessão e dispositivo** | Opcional: listar sessões ativas no perfil e “Encerrar outras sessões” | Usuário consegue revogar acessos em dispositivos perdidos ou públicos |
| **2FA (MFA)** | Habilitar segundo fator (ex.: TOTP) no Supabase Auth para contas profissionais | Fortalece login; ajuda em auditorias e LGPD |

### 1.2 Autorização (quem pode fazer o quê)
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **RBAC consistente** | Em toda Server Action e API que toca em Patient/Evolution, checar `userId` (e role ADMIN quando aplicável) | Garante que “só dono do dado” ou admin acesse; evita IDOR |
| **Admin-only** | Rotas e ações de admin (`/api/admin/*`, cleanup, etc.) checarem `user.role === 'ADMIN'` além de autenticado | Impede usuário comum de chamar funções sensíveis |
| **Rate limit** | Manter e revisar limites (login, signup, geração de evolução) e considerar por IP + por userId | Mitiga abuso e força bruta ao escalar |

### 1.3 Dados em trânsito e em repouso
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **HTTPS só** | Já comum na Vercel; garantir que `NEXT_PUBLIC_APP_URL` e redirects usem sempre `https://` | Dados não trafegam em claro |
| **Secrets** | Nunca commitar `.env`; usar só variáveis de ambiente (Vercel/Supabase); rotação periódica de chaves sensíveis | Reduz risco de vazamento por repo ou backup |
| **Backup e retenção** | Definir política de backup do Supabase (e retenção de logs) e, se necessário, criptografia adicional em repouso | LGPD e recuperação ante incidente |

### 1.4 API e superfície de ataque
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **RLS com tenant** | Quando/quase escalar uso do PostgREST ou Realtime, adicionar coluna `auth_user_id` (UUID do Supabase Auth) na `User` e policies RLS `auth.uid() = auth_user_id` nas tabelas sensíveis | Isolamento por tenant direto no banco; defesa em profundidade |
| **CORS e headers** | Manter CORS restrito e headers de segurança (CSP, HSTS, etc.) no `next.config` | Reduz risco de XSS e uso indevido do domínio |
| **Validação de entrada** | Validar e sanitizar todo input (formulários, query params) com Zod ou equivalente antes de gravar ou chamar IA/PDF | Reduz injection e dados malformados ao escalar volume |

### 1.5 Auditoria e resposta a incidentes
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **Logs estruturados** | Logar (sem PII em texto livre) falhas de auth, acessos a dados sensíveis e ações admin em um formato consultável | Investigação e auditoria LGPD |
| **Sentry (ou similar)** | Manter erros e performance no Sentry; classificar alertas por severidade e evitar vazamento de dados no corpo do erro | Detecção rápida de bugs e abusos |
| **Plano de resposta** | Documentar: quem avisa em caso de vazamento, como revogar acessos e como comunicar aos afetados (LGPD) | Resposta ordenada e em prazo |

---

## 2. Escalabilidade

### 2.1 Banco de dados
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **Pooler** | Já usar pooler (ex.: Supabase pooler) para conexões; manter `DATABASE_URL` (pooler) para app e `DIRECT_URL` para migrations | Suporta muitas conexões simultâneas sem esgotar o Postgres |
| **Índices** | Revisar queries lentas (Patient por `userId`, Evolution por `patientId`/`date`, etc.) e adicionar índices conforme uso real | Latência estável com mais dados e mais usuários |
| **Read replicas** | Quando o tráfego de leitura crescer, considerar read replica no Supabase para listagens e relatórios | Separa leitura de escrita e escala leitura |

### 2.2 Aplicação (Next.js / Vercel)
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **Server Actions** | Manter lógica pesada (IA, PDF, Prisma) em Server Actions ou API routes; evitar lógica pesada no cliente | Escala no servidor; cliente leve |
| **Cache** | Usar `revalidatePath`/`revalidateTag` onde já faz sentido; no futuro considerar cache de listagens (ex.: pacientes) com TTL curto | Menos carga no banco e respostas mais rápidas |
| **Upload de arquivos** | Áudio/PDF grandes: considerar upload direto para Supabase Storage (signed URL) em vez de passar pelo Server Action | Evita timeout e uso de memória no serverless |
| **Filas** | Para geração de PDF/IA pesada, no futuro considerar fila (ex.: Inngest, Trigger.dev, ou Supabase Edge Functions em background) | Evita timeout em request e permite retry/backoff |

### 2.3 Infra e resiliência
| Passo | O que fazer | Por quê |
|-------|----------------|--------|
| **Health check** | Endpoint `/api/health` que verifica DB (e opcionalmente Supabase Auth) e retorna 200/503 | Monitoramento e load balancer sabem se o app está saudável |
| **Limites da Vercel** | Conhecer limites de função (tempo, memória, tamanho de body) e desenhar fluxos (ex.: áudio) dentro deles | Evita falhas silenciosas ao escalar |
| **Feature flags** | Para features novas ou experimentais, considerar flags (env ou serviço) para ligar/desligar sem deploy | Rollout gradual e rollback rápido |

---

## 3. Ordem sugerida (próximos 3–6 meses)

1. **Curto prazo (já fazer)** — concluído  
   - Revisar todas as Server Actions/APIs que tocam Patient/Evolution e garantir checagem de `userId` (e role admin onde couber).  
   - Garantir que rotas admin exijam `role === 'ADMIN'`.  
   - Manter rate limit e Sentry ativos; definir um “plano de resposta” mínimo (quem age em caso de vazamento).  
   - **Feito:** plano de resposta em `docs/INCIDENT-RESPONSE.md`; health check em `GET /api/health`.

2. **Médio prazo**  
   - Adicionar `auth_user_id` na `User` e policies RLS por tenant nas tabelas sensíveis (quando/quase usar PostgREST ou Realtime). Ver `docs/RLS-TENANT-POLICIES.md`.  
   - Habilitar 2FA para contas profissionais. Ver `docs/2FA-SETUP.md`.  
   - Endpoint de health (feito) e revisão de índices conforme uso real. Ver `docs/INDEX-REVIEW.md`.

3. **Quando o uso crescer**  
   - Upload de áudio/arquivos via signed URL para Storage.  
   - Filas para jobs pesados (PDF/IA).  
   - Backups e política de retenção alinhadas à LGPD.

---

## 4. Checklist rápido (segurança)

- [x] Todas as ações que leem/escrevem Patient/Evolution checam `userId` (e admin quando aplicável).
- [x] Rotas e funções admin checam `user.role === 'ADMIN'`.
- [ ] Nenhum secret no código; apenas em env (Vercel/Supabase).
- [x] Rate limit ativo em login, signup e geração por IA.
- [x] RLS ativo nas tabelas expostas (já feito) e, no futuro, policies por tenant onde fizer sentido.
- [ ] Erros monitorados (ex.: Sentry) e sem vazamento de PII nos logs.
- [ ] HTTPS em produção e redirects para HTTPS.

Plano de resposta a incidentes: `docs/INCIDENT-RESPONSE.md`. Health check: `GET /api/health`.

Este documento pode ser revisitado a cada release ou trimestre para ajustar prioridades conforme crescimento e regulamentação.
