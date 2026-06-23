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
| Dashboard home (resumo, atalhos, plano) | ✅ `/dashboard` | ✅ | ❌ | 🟡 `GET /me` parcial | Criar tab Home com stats + atalhos |
| Nova evolução | ✅ | ✅ | 🟡 `/evolution` | ✅ | Ver secção 2 |
| Pacientes (lista) | ✅ | ✅ | ✅ `/patients` | ✅ | |
| Chat clínico PRO | ✅ | ✅ | ❌ | 🔌 | Novo módulo API v1 + UI |
| Agenda semanal | ✅ | ✅ | 🟡 `/agenda` | 🟡 | Ver secção 4 |
| Consultório financeiro | ✅ | ✅ | ❌ | 🔌 | Novo módulo API v1 + UI |
| Gerar documento | ✅ | ✅ | 🟡 `/documents` | 🟡 | Ver secção 5 |
| Estatísticas | ✅ | ✅ | ❌ | 🔌 | |
| Meu perfil | ✅ | ✅ | 🟡 `/profile` | 🟡 `GET /me` | Edição perfil + logo + fiscal |
| Suporte & feedback | ✅ | ✅ | ❌ | 🔌 | |
| Planos / assinatura | ✅ | ✅ | 🟡 link web | 🟡 | Ver secção 8 |
| Dicas de gravação | ✅ | ✅ | ❌ | — | Conteúdo estático; reutilizar `recording-tip-steps` |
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
| Detecção nome similar / novo paciente | ✅ | ❌ | 🔌 | P2 |
| Evoluir a partir da agenda (slot) | ✅ | ✅ deep link + banner | ✅ bootstrap + save | P2 |
| Copiar última evolução | ✅ | ✅ panel + merge | ✅ `/last-evolution-copy` | P2 |
| Anexos de exame (imagem/PDF) | ✅ | ✅ signed URL + picker | ✅ | — |
| Modo só exames | ✅ | ✅ botão dedicado | ✅ evolution | P2 |
| Merge / exames adicionais | ✅ | ✅ mergeMode + existingContent | ✅ FormData | P2 |
| Revisão por texto (revisionMode) | ✅ | ❌ | ✅ | P3 |
| Speech-to-text live (Web Speech) | ✅ browser | N/A | — | Opcional nativo depois |
| Gerar PDF + download/email | ✅ | ✅ share PDF pós-save | ✅ `/evolution/pdf` | — |
| Enrichment tools (áudio extra pós-gravação) | ✅ | ❌ | ✅ | P3 |
| Banner limites plano + upgrade | ✅ | ✅ PlanLimitsBanner | ✅ `/me` usage | — |

---

## 3. Pacientes (`/dashboard/patients`, `/patients/[id]`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Lista + busca | ✅ | ✅ TextInput + filtro | ✅ `?q=` | P1 busca |
| Ficha resumo clínico | ✅ | 🟡 | ✅ detail | P1 |
| Tópicos do caso (highlights) | ✅ | 🟡 | ✅ | — |
| Action items checklist | ✅ | 🟡 só leitura | 🔌 PATCH evolução | P1 |
| Handout paciente | ✅ | 🟡 | ✅ | — |
| Tab histórico evoluções | ✅ | ✅ lista completa | ✅ | P1 lista completa |
| Tab evolução visual (timeline) | ✅ | ❌ | 🔌 | P2 |
| Tab exames/documentos pasta | ✅ PRO | ✅ PatientExamFolder | ✅ `/patients/:id/exams` | P1 |
| Métricas paciente | ✅ | ❌ | 🔌 | P2 |
| Cor agenda paciente | ✅ | ❌ | 🔌 | P2 |
| Painel fiscal paciente | ✅ | ❌ | 🔌 | P3 |
| Nova evolução da ficha | ✅ | ✅ deep link | — | — |
| Chat clínico da ficha | ✅ | ❌ | 🔌 | P1 |

---

## 4. Agenda (`/dashboard/agenda`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Vista semanal + feriados BR | ✅ | ✅ semana + feriados API | ✅ GET range + holidays | P1 |
| Criar/editar marcação | ✅ | ✅ modal criar/editar | ✅ POST/PATCH | P1 |
| Cancelar | ✅ | ✅ | ✅ cancel | — |
| Picker paciente / novo paciente | ✅ | ✅ modal | ✅ agenda/patients | P1 |
| Conflito + slots sugeridos | ✅ | ✅ Alert 409 | ✅ 409 + details | P2 |
| Cores confirmação (amarelo/verde) | ✅ STARTER+ | ❌ | 🔌 | P2 |
| Meta consulta (tipo, preço, serviço) | ✅ | ❌ | 🔌 | P2 |
| Lote plano tratamento | ✅ | ❌ | 🔌 | P3 |
| Projeção financeira semana | ✅ STARTER+ | ❌ | 🔌 | P3 |
| Intake voz/OCR (agendar por áudio) | ✅ STARTER+ | ✅ AgendaIntakePanel | ✅ `/agenda/intake` | P2 |
| Evoluir do slot | ✅ | ✅ botão Evoluir | ✅ bootstrap | P2 |
| Google Calendar sync | ✅ | ❌ | 🔌 OAuth web | P3 🌐 OAuth |
| Relatórios agenda voz (PRO) | ✅ | ❌ | 🔌 | P3 |

---

## 5. Gerar documento (`/dashboard/generate-document`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Tipos de documento | ✅ | 🟡 chips | ✅ types | — |
| Quota mensal | ✅ | 🟡 texto | ✅ quota | — |
| Gerar PDF IA | ✅ | 🟡 + share | ✅ generate | P1 |
| Templates upload/gestão | ✅ | 🟡 lista modelos | ✅ templates GET | P2 |
| Revisão rascunho IA | ✅ | ✅ revisar com IA | ✅ `/documents/revise` | P2 |
| Extração resumo evoluções | ✅ | ✅ das evoluções | ✅ extract-summary | P2 |
| Enrichment áudio/OCR | ✅ | ✅ áudio + anexo | ✅ evolution merge | P2 |
| Email destino | ✅ | ✅ campo e-mail | ✅ campo JSON | P2 |
| Pasta paciente (examId) | ✅ | ❌ | ✅ examId resposta | P1 |

---

## 6. Chat clínico PRO (`/dashboard/clinical-chat`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Lista pacientes chat | ✅ | ❌ | 🔌 | P1 |
| Thread + histórico | ✅ | ❌ | 🔌 | P1 |
| Envio texto | ✅ | ❌ | 🔌 | P1 |
| Áudio pergunta | ✅ | ❌ | 🔌 | P2 |
| Busca evidência (PubMed/Perplexity) | ✅ | ❌ | 🔌 | P1 |
| Cota evidência | ✅ | ❌ | 🔌 | P1 |
| Limpar sessão | ✅ | ❌ | 🔌 | P2 |
| Gate PRO | ✅ | ❌ | ✅ plan em `/me` | — |

---

## 7. Consultório financeiro (`/dashboard/finances`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Agente financeiro (texto/áudio/foto) | ✅ | ❌ | 🔌 | P1 |
| Lançamentos manuais | ✅ | ❌ | 🔌 | P1 |
| Serviços profissionais | ✅ | ❌ | 🔌 | P2 |
| Pacotes / sessões | ✅ | ❌ | 🔌 | P2 |
| Despesas recorrentes | ✅ | ❌ | 🔌 | P2 |
| Relatório período | ✅ | ❌ | 🔌 | P1 |
| Export fiscal | ✅ | ❌ | 🔌 | P3 |
| Gate plano | ✅ | ❌ | ✅ `/me` | — |

---

## 8. Planos, billing e conta

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Ver plano efectivo + limites | ✅ | 🟡 | ✅ `/me` | P1 UI completa |
| Comparar planos FREE/STARTER/PRO | ✅ | ❌ | 🔌 ou 🌐 | P1 |
| Checkout Stripe | ✅ | 🌐 browser | 🌐 | **Sem IAP** — política Apple/Google |
| Portal assinatura Stripe | ✅ | 🟡 link | ✅ billing URL | — |
| Banner uso próximo limite | ✅ | ❌ | 🔌 | P1 |
| OAuth Google login | ✅ web | ❌ | 🔌 deep link | P2 |

---

## 9. Perfil (`/dashboard/profile`)

| Sub-feature | Web | Mobile | API v1 | Prioridade |
|-------------|-----|--------|--------|------------|
| Ver nome, email, conselho | ✅ | 🟡 | ✅ `/me` | — |
| Editar dados profissionais | ✅ | ❌ | 🔌 PATCH profile | P1 |
| Logo clínica upload | ✅ | ❌ | 🔌 | P2 |
| Secção fiscal (NF) | ✅ | ❌ | 🔌 | P3 |
| Logout | ✅ | ✅ | — | — |

---

## 10. Estatísticas, suporte, conteúdo

| Feature | Web | Mobile | API v1 | Prioridade |
|---------|-----|--------|--------|------------|
| Stats / métricas | ✅ | ❌ | 🔌 | P2 |
| Suporte & feedback | ✅ | ❌ | 🔌 | P2 |
| Dicas gravação (estático) | ✅ | ❌ | — copy local | P3 |
| Instalar PWA | ✅ | N/A nativo | — | — |

---

## 11. Resumo quantitativo (jun/2026)

| Área | ✅ Mobile | 🟡 Parcial | ❌ Pendente |
|------|-----------|------------|-------------|
| Auth + sessão | login, logout | refresh | OAuth Google |
| Pacientes + evolução core | lista, ficha, áudio, save, exames, PDF, merge, slot, copiar | revisão card | enrichment, revisionMode |
| Agenda | semana, feriados, criar/editar, intake, evoluir | cores meta | lote, projeção financeira |
| Documentos | gerar, share, revisão, templates, enrichment | — | upload templates |
| Chat / Finanças / Stats | — | — | **100% pendente** |
| Planos | link web | plano em `/me` | comparativo in-app |

**Estimativa:** ~50–55% paridade funcional (M2.8 + M2.9); meta lojas = **≥95%** (exceção documentada: checkout Stripe via browser).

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
| **M3.0** | Chat clínico PRO (API v1 + streaming) | Chat 100% |
| **M3.1** | Financeiro consultório (API v1 + agente) | Finanças 100% |
| **M3.2** | Dashboard home, stats, suporte, planos UI, perfil edit | Restante ~95% |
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
