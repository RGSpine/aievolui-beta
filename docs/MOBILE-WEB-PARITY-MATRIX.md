# Matriz de paridade Web ↔ Mobile (lojas)

> **Princípio de produto (redefinido jun/2026):** o app nativo iOS/Android deve oferecer **todas** as features e funções do dashboard web, com **layout adaptado ao mobile** (referência de UX: PWA já validada). Mesmo backend, mesmos dados, mesmos limites de plano. O mobile **não** é um subconjunto permanente — é o **mesmo produto** em outro shell.

Legenda de status mobile:

| Símbolo | Significado |
|---------|-------------|
| ✅ | Implementado no app Expo (`apps/mobile/`) |
| 🟡 | MVP / parcial — fluxo principal existe, falta paridade fina |
| ❌ | Pendente no mobile |
| 🔌 | Bloqueado: falta rota **API v1** (hoje só Server Action web) |
| 🌐 | Abre browser in-app (obrigatório por política de loja ou checkout Stripe) |

Referência web: `src/lib/dashboard-nav-pages.ts` + fichas dinâmicas.

---

## 1. Navegação principal

| Feature | Web | PWA | Mobile | API v1 | Notas |
|---------|-----|-----|--------|--------|-------|
| Dashboard home (resumo, atalhos, plano) | ✅ `/dashboard` | ✅ | ✅ `/home` | ✅ `GET /me` | Atalhos + uso do plano |
| Nova evolução | ✅ | ✅ | 🟡 `/evolution` | ✅ | Ver secção 2 |
| Pacientes (lista) | ✅ | ✅ | ✅ `/patients` | ✅ | |
| Chat clínico PRO | ✅ | ✅ | 🟡 `/chat` | ✅ | Ver secção 6 |
| Agenda semanal | ✅ | ✅ | ✅ `/agenda` | ✅ | Inclui lote, projeção e relatórios |
| Consultório financeiro | ✅ | ✅ | ✅ `/finances` | ✅ | Relatório, extrato, lançamento, agente, catálogo, pacotes, despesas fixas |
| Gerar documento | ✅ | ✅ | 🟡 `/documents` | 🟡 | Ver secção 5 |
| Estatísticas | ✅ | ✅ | ✅ | ✅ `/stats` | Via Conta |
| Meu perfil | ✅ | ✅ | 🟡 `/profile` | ✅ `GET/PATCH /me` + logo/fiscal | Certificado A1 / Notaas na web |
| Suporte & feedback | ✅ | ✅ | ✅ | ✅ `/support` | Via Conta |
| Planos / assinatura | ✅ | ✅ | ✅ info + 🌐 checkout | ✅ `/plans` | Sem IAP |
| Dicas de gravação | ✅ | ✅ | ✅ | — | Texto + imagens do site |
| Mapa de Saúde (paciente) | ✅ | ✅ | 🟡 | 🟡 `/patient/*` | Vitrine com marcação no app |
| Admin (`/admin`) | ✅ dono | ✅ | ❌ | 🔌 | Só role ADMIN; pode ficar web-only por segurança |

---

## 2. Nova evolução (`/dashboard/new-evolution`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Gravação áudio + timer / limite plano | ✅ | ✅ | ✅ | — |
| Upload signed URL (áudio longo) | ✅ | ✅ | ✅ | — |
| Job assíncrono (poll) | ✅ | ✅ | ✅ | — |
| Revisão structured + action items + handout | ✅ | 🟡 card revisão | ✅ save | P1 |
| Salvar evolução no histórico | ✅ PDF+DB | ✅ `POST /evolution/save` | ✅ | — |
| Selecionar paciente existente | ✅ | ✅ PatientPicker | ✅ | — |
| Detecção nome similar / novo paciente | ✅ | ✅ alerta pós-IA | ✅ `/patients/similar` | — |
| Evoluir a partir da agenda (slot) | ✅ | ✅ deep link + banner | ✅ bootstrap + save | P2 |
| Copiar última evolução | ✅ | ✅ panel + merge | ✅ `/last-evolution-copy` | P2 |
| Anexos de exame (imagem/PDF) | ✅ | ✅ signed URL + picker | ✅ | — |
| Modo só exames | ✅ | ✅ botão dedicado | ✅ evolution | P2 |
| Merge / exames adicionais | ✅ | ✅ mergeMode + existingContent | ✅ FormData | P2 |
| Revisão por texto (revisionMode) | ✅ | ✅ | ✅ | — |
| Speech-to-text live (Web Speech) | ✅ browser | N/A | — | Opcional nativo depois |
| Gerar PDF + download/email | ✅ | ✅ share PDF pós-save | ✅ `/evolution/pdf` | — |
| Enrichment tools (áudio extra pós-gravação) | ✅ | ✅ merge pós-IA | ✅ | — |
| Banner limites plano + upgrade | ✅ | ✅ PlanLimitsBanner | ✅ `/me` usage | — |

---

## 3. Pacientes (`/dashboard/patients`, `/patients/[id]`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Lista + busca | ✅ | ✅ TextInput + filtro | ✅ `?q=` | P1 busca |
| Ficha resumo clínico | ✅ | 🟡 | ✅ detail | P1 |
| Tópicos do caso (highlights) | ✅ | 🟡 | ✅ | — |
| Action items checklist | ✅ | ✅ toggle | ✅ `/action-items/toggle` | — |
| Handout paciente | ✅ | ✅ na ficha | ✅ | — |
| Tab histórico evoluções | ✅ | ✅ lista completa | ✅ | P1 lista completa |
| Tab evolução visual (timeline) | ✅ | 🟡 séries + barras + CRUD | ✅ `/patients/:id/metrics` | P2 IA/gráficos avançados na web |
| Tab exames/documentos pasta | ✅ PRO | ✅ PatientExamFolder | ✅ `/patients/:id/exams` | P1 |
| Métricas paciente | ✅ | ✅ ficha JSON + Evolução visual | ✅ detail + `/metrics` | — |
| Cor agenda paciente | ✅ | ✅ paleta | ✅ `/agenda-color` | — |
| Painel fiscal paciente | ✅ | ✅ CPF/consentimento | ✅ GET/PATCH `/patients/:id/fiscal` | NFS-e na web |
| Nova evolução da ficha | ✅ | ✅ deep link | — | — |
| Chat clínico da ficha | ✅ | ✅ link Ester | ✅ | P1 |

---

## 4. Agenda (`/dashboard/agenda`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Vista semanal + feriados BR | ✅ | ✅ semana + feriados API | ✅ GET range + holidays | P1 |
| Criar/editar marcação | ✅ | ✅ modal criar/editar | ✅ POST/PATCH | P1 |
| Cancelar | ✅ | ✅ | ✅ cancel | — |
| Picker paciente / novo paciente | ✅ | ✅ modal | ✅ agenda/patients | P1 |
| Conflito + slots sugeridos | ✅ | ✅ Alert 409 | ✅ 409 + details | P2 |
| Cores confirmação (amarelo/verde) | ✅ STARTER+ | ✅ + confirmar rápido | ✅ PATCH | — |
| Meta consulta (preço, notas, título) | ✅ | ✅ form | ✅ | serviço catálogo ainda web |
| Lote plano tratamento | ✅ | ✅ | ✅ `/agenda/treatment-batch` | — |
| Projeção financeira semana | ✅ STARTER+ | ✅ client | — appointments | — |
| Intake voz/OCR (agendar por áudio) | ✅ STARTER+ | ✅ AgendaIntakePanel | ✅ `/agenda/intake` | P2 |
| Evoluir do slot | ✅ | ✅ botão Evoluir | ✅ bootstrap | P2 |
| Google Calendar sync | ✅ | 🟡 status+sync; ligar 🌐 | ✅ `/agenda/google-calendar` | OAuth Auth.js na web |
| Relatórios agenda voz (PRO) | ✅ | ✅ | ✅ `/agenda/report` | Premium |

---

## 5. Gerar documento (`/dashboard/generate-document`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Tipos de documento | ✅ | 🟡 chips | ✅ types | — |
| Quota mensal | ✅ | 🟡 texto | ✅ quota | — |
| Gerar PDF IA | ✅ | 🟡 + share | ✅ generate | P1 |
| Templates upload/gestão | ✅ | ✅ lista+upload+apagar | ✅ GET/POST/DELETE templates | — |
| Revisão rascunho IA | ✅ | ✅ revisar com IA | ✅ `/documents/revise` | P2 |
| Extração resumo evoluções | ✅ | ✅ das evoluções | ✅ extract-summary | P2 |
| Enrichment áudio/OCR | ✅ | ✅ áudio + anexo | ✅ evolution merge | P2 |
| Email destino | ✅ | ✅ campo e-mail | ✅ campo JSON | P2 |
| Pasta paciente (examId) | ✅ | ✅ alerta + abrir ficha | ✅ examId resposta | — |

---

## 6. Chat clínico PRO (`/dashboard/clinical-chat`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Lista pacientes chat | ✅ | ✅ `/chat` | ✅ | P1 |
| Thread + histórico | ✅ | ✅ | ✅ | P1 |
| Envio texto | ✅ | ✅ | ✅ | P1 |
| Áudio pergunta | ✅ | ✅ | ✅ | P2 |
| Busca evidência (PubMed/Perplexity) | ✅ | ✅ no envio | ✅ | P1 |
| Cota evidência | ✅ | ✅ após envio | ✅ `/quota` | P1 |
| Limpar sessão | ✅ | ✅ | ✅ DELETE | P2 |
| Gate PRO | ✅ | ✅ upsell + site | ✅ | — |

---

## 7. Consultório financeiro (`/dashboard/finances`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Agente financeiro (texto/áudio/foto) | ✅ | ✅ confirma antes de gravar | ✅ | P1 |
| Lançamentos manuais | ✅ | ✅ | ✅ | P1 |
| Serviços profissionais | ✅ | ✅ catálogo | ✅ | P2 |
| Pacotes / sessões | ✅ | ✅ `/finances/purchases` | ✅ GET/POST | — |
| Despesas recorrentes | ✅ | ✅ `/finances/recurring` ADMIN | ✅ GET/POST/PATCH | — |
| Relatório período | ✅ | ✅ mês | ✅ | P1 |
| Export fiscal | ✅ | ✅ CSV Receita Saúde | ✅ GET/POST `/finances/fiscal-export` | NFS-e/A1 na web |
| Gate plano | ✅ | ✅ upsell Premium | ✅ `/me` | — |

---

## 8. Planos, billing e conta

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Ver plano efectivo + limites | ✅ | ✅ | ✅ `/me` + `/plans` | — |
| Comparar planos (Básico→Clínica) | ✅ | ✅ | ✅ `/plans` | Checkout 🌐 |
| Checkout Stripe | ✅ | 🌐 browser | 🌐 | **Sem IAP** — política Apple/Google |
| Portal assinatura Stripe | ✅ | 🟡 link | ✅ billing URL | — |
| Banner uso próximo limite | ✅ | ✅ home | ✅ `/me` | — |
| OAuth Google login | ✅ web | ✅ `signInWithGoogle` + `aievolui://auth/callback` | — Supabase | Redirect no painel Supabase |

---

## 9. Perfil (`/dashboard/profile`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Ver nome, email, conselho | ✅ | ✅ | ✅ `/me` | — |
| Editar dados profissionais | ✅ | ✅ | ✅ PATCH `/me` | P1 |
| Logo clínica upload | ✅ | ✅ | ✅ `POST/DELETE /me/logo` | — |
| Secção fiscal (dados) | ✅ | ✅ | ✅ `GET/PATCH /me/fiscal` | Certificado A1 na web |
| Logout | ✅ | ✅ | — | — |

---

## 10. Estatísticas, suporte, conteúdo

| Feature | Web | Mobile | API v1 | Prioridade |
|---------|-----|--------|--------|------------|
| Stats / métricas | ✅ | ✅ | ✅ | P2 |
| Suporte & feedback | ✅ | ✅ | ✅ | P2 |
| Dicas gravação (estático) | ✅ | ✅ | — copy local | — |
| Instalar PWA | ✅ | N/A nativo | — | — |

---

## 11. Resumo quantitativo (jun/2026)

| Área | ✅ Mobile | 🟡 Parcial | ❌ Pendente |
|------|-----------|------------|-------------|
| Auth + sessão | login, logout, refresh JWT, Google OAuth | — | — |
| Pacientes + evolução core | lista, ficha, áudio, save, exames, PDF, merge, slot, copiar, action items, handout, métricas+Evolução visual CRUD, revisionMode, homônimos, enrichment, cor agenda | revisão card; gráficos avançados/IA métricas | — |
| Agenda | semana, feriados, criar/editar, intake, evoluir, confirmar, preço, lote, projeção, relatórios, Google sync/status | ligar Calendar 🌐 | — |
| Documentos | gerar, share, revisão, templates, enrichment | — | upload templates |
| Chat / Finanças / Stats | chat+indicações; caixa+agente+catálogo+pacotes+recorrentes+export CSV; stats; suporte; home; dicas | — | NFS-e emissão |
| Planos / Perfil | comparativo in-app; logo; fiscal dados | certificado A1 / emissão NFS-e / IAP | EAS lojas |

**Estimativa:** ~95–97% paridade funcional; meta lojas = **≥95%** (exceções: checkout Stripe 🌐; Google Calendar *ligar* 🌐; NFS-e/A1 na web; admin web-only).

---

## 12. Roadmap de entrega mobile (paridade)

Ordem sugerida — cada fase exige **API v1** antes ou junto da UI:

| Fase | Entrega | Paridade alvo |
|------|---------|---------------|
| **M2.6** | Deploy API atual + polish evolução (exames, PDF, limites UI) | Nova evolução ~80% |
| **M2.6b** | Merge, copiar última, evoluir do slot agenda | Nova evolução ~90% |
| **M2.7** | Ficha paciente completa + pasta exames + busca | Pacientes ~85% |
| **M2.8** | Agenda paridade PWA (semana, editar, intake) | Agenda ~80% ✅ |
| **M2.9** | Documentos paridade (templates, revisão) | Documentos ~90% ✅ |
| **M3.0** | Chat clínico PRO (API v1 + thread + Indicações) | Chat ✅ |
| **M3.1** | Financeiro consultório (API v1 + agente) | Finanças 100% |
| **M3.2** | Dashboard home, stats, suporte, planos UI, perfil+logo+fiscal | ✅ (checkout 🌐) |
| **M3.3** | TestFlight / Play Internal → lojas | Go-live paridade |

---

## 13. Exceções aceitas (não são “menos produto”)

1. **Pagamento Stripe** — fluxo de checkout abre **Safari/Chrome** (sem IAP). Comparativo de planos e limites **ficam no app**.
2. **Google Calendar OAuth** — pode abrir browser para consent; sync continua no backend.
3. **Admin `/admin`** — opcional no mobile; recomendado manter web-only salvo necessidade operacional.
4. **Instalar PWA** — irrelevante no binário nativo.

Tudo o resto em `DASHBOARD_NAV_PAGES` deve existir no app nativo.

---

## 14. Referências

- Navegação web: `src/lib/dashboard-nav-pages.ts`
- Mobile atual: `apps/mobile/app/(app)/`
- API v1: `docs/MULTI-PLATFORM-ROADMAP.md`
- Deploy faseado: `docs/MOBILE-DEPLOY-STRATEGY.md`
- Plano mobile: `docs/FASE-2-MOBILE-EXPO.md`
