# Checklist E2E — app mobile (Expo Go → TestFlight/Play Internal)

> Objetivo: provar que **todas as funções** do app rodam contra o backend real
> antes de P3/P4/P5. Marcar ✅/❌ com data e build.
> Estado vivo: [`MOBILE-PUBLISH-STATUS.yaml`](./MOBILE-PUBLISH-STATUS.yaml) (passo **P2**).

## 0. Pré-voo (faz antes de cada ronda)

```bash
cd apps/mobile && nvm use && npm run start:tunnel
curl -s -o /dev/null -w "%{http_code}\n" https://www.aievolui.com.br/api/v1/health   # 200
cd .. && cd .. && npm run test:mobile-api                                            # 46/46
```

- [ ] API smoke 46/46 (`npm run test:mobile-api`)
- [ ] Expo Go 54 instalado (Android APK / iOS App Store)
- [ ] Tunnel `exp.direct` (não `172.22.x`)
- [ ] Sem token `EXPO_TOKEN` inválido no ambiente

## 1. Autenticação e gateway

| # | Passo | Esperado |
|---|-------|----------|
| 1.1 | Welcome aparece com fundo e 2 cards | Sim |
| 1.2 | “Sou profissional” → login pro | Consultório |
| 1.3 | “Sou paciente” → login paciente | Mapa de Saúde (**não** consultório) |
| 1.4 | Olho da senha mostra/oculta | Sim |
| 1.5 | Lembrar e-mail: reabrir app mantém o e-mail | Sim (só e-mail) |
| 1.6 | Esqueci a senha → e-mail chega com link | Link abre `aievolui://auth/callback` |
| 1.7 | Criar conta de paciente → entra direto no Mapa | Sim |
| 1.8 | Mesmo e-mail pro+paciente: cada lado respeita a escolha | Sim (`/whoami?intent`) |
| 1.9 | Logout (Conta → Sair) e novo login | Volta ao Welcome |

## 2. Profissional — core clínico

| # | Fluxo | Ecrã |
|---|-------|------|
| 2.1 | Início mostra nome, plano, limites | `(app)/home` |
| 2.2 | Botão **Mapa** troca para paciente | `(patient)` |
| 2.3 | Pacientes: lista, busca, pull-to-refresh | `patients` |
| 2.4 | Ficha: resumo, action items toggle, histórico | `patients/[id]` |
| 2.5 | Ficha → pasta de exames abre | `patients/[id]` |
| 2.6 | Ficha → métricas / evolução visual | `patients/[id]/metrics` |
| 2.7 | Ficha → fiscal do paciente | `patients/[id]/fiscal` |
| 2.8 | Nova evolução: gravar áudio ≤ 2 min, parar, IA devolve revisão | `evolution` |
| 2.9 | Salvar evolução → PDF disponível (share) | `evolution` |
| 2.10 | Evolução a partir de slot da agenda (banner) | `evolution` |
| 2.11 | Copiar última evolução | `evolution` |
| 2.12 | Anexar exame (PDF/imagem) na evolução | `evolution` |

## 3. Profissional — agenda

| # | Fluxo |
|---|-------|
| 3.1 | Semana atual, navegar ‹ ›, botão Hoje |
| 3.2 | Feriados nacionais aparecem |
| 3.3 | Criar marcação (dia + formulário) |
| 3.4 | Editar / cancelar / confirmar rápido (long-press) |
| 3.5 | Projeção da semana com contagem |
| 3.6 | Intake por áudio (“marca amanhã 14h com…”) |
| 3.7 | Relatório de agenda por voz (PRO) |
| 3.8 | Lote de plano de tratamento |
| 3.9 | Google Calendar: ver status; “ligar” abre browser |
| 3.10 | Evoluir direto do slot |

## 4. Profissional — documentos

| # | Fluxo |
|---|-------|
| 4.1 | Tipos de documento carregam + quota |
| 4.2 | Escolher paciente e gerar PDF |
| 4.3 | Revisar com IA |
| 4.4 | “Das evoluções” (extrair resumo) |
| 4.5 | + Áudio e + Anexo no documento |
| 4.6 | Enviar modelo (PDF/imagem) e apagar (long-press) |
| 4.7 | E-mail de destino + share do PDF |

## 5. Profissional — financeiro

| # | Fluxo |
|---|-------|
| 5.1 | Resumo do mês (bruto/líquido) |
| 5.2 | Lançamento manual entrada/despesa |
| 5.3 | Agente por texto → confirma antes de gravar |
| 5.4 | Agente por áudio |
| 5.5 | Catálogo de serviços (criar/editar) |
| 5.6 | Pacotes / sessões |
| 5.7 | Despesas recorrentes (ADMIN) |
| 5.8 | Export CSV Receita Saúde |
| 5.9 | Gate Premium quando plano não permite |

## 6. Profissional — chat, stats, perfil

| # | Fluxo |
|---|-------|
| 6.1 | Ester: lista de pacientes, gate PRO |
| 6.2 | Thread: enviar pergunta, resposta com fontes |
| 6.3 | Indicações (recomendações) |
| 6.4 | Estatísticas (volume/perfil clínico) |
| 6.5 | Suporte/feedback |
| 6.6 | Planos: comparar, checkout abre browser (sem IAP) |
| 6.7 | Perfil: editar dados, upload logo, fiscal |
| 6.8 | Dicas de gravação |

## 7. Paciente — Mapa de Saúde

| # | Fluxo |
|---|-------|
| 7.1 | Home: avatar, nome, perfil ativo, disclaimer |
| 7.2 | Chips de dependentes alternam perfil | 
| 7.3 | 1 · Captar: gravar áudio ou anexar laudo |
| 7.4 | 2 · Estado: panorama + tarefas toggle + **Corrigir panorama** |
| 7.5 | 3 · Hoje: salvar água/sono/movimento |
| 7.6 | 4 · Relato: guardar texto **e** gravar em áudio (transcreve) |
| 7.7 | 5 · Agenda: próximas/realizadas + marcar na vitrine |
| 7.8 | 6 · Consultas: explicação, orientações |
| 7.9 | 7 · Linha: timeline + compartilhar com profissional |
| 7.10 | 8 · Perguntas: assistente responde com fontes |
| 7.11 | Vitrine: filtrar, reservar horário |
| 7.12 | Conta paciente: completar telefone/nascimento (libera vitrine) e sair |

## 8. Transversais

| # | Item |
|---|------|
| 8.1 | Tema claro/escuro segue sistema |
| 8.2 | Texto não corta em fonte grande (acessibilidade) |
| 8.3 | Alvos de toque ≥ 44px |
| 8.4 | Sem “Unable to activate keep awake” não tratado |
| 8.5 | Deep link `aievolui://` (convite/OAuth) |
| 8.6 | App em background → volta sem crash |
| 8.7 | Rede fraca: mensagens de erro claras (sem stack) |
| 8.8 | Limite de dispositivos: 2º aparelho mostra aviso do plano |

## 9. Gaps conhecidos (fechar antes de “100%”)

| Gap | Onde | Estado |
|-----|------|--------|
| Relato por **áudio** (paciente) | `(patient)/section/relato` | ✅ `/patient/journal-audio` |
| **Editar panorama** | `(patient)/section/estado` | ✅ `/patient/panorama` |
| Perfil do paciente (telefone/nascimento) | `(patient)/account` | ✅ `/patient/profile` GET/PATCH |
| Certificado A1 / NFS-e | web-only (aceito) | — |
| Admin `/admin` | web-only (aceito) | — |

## 10. Registo da ronda

| Data | Build | Tester | Resultado |
|------|-------|--------|-----------|
| 2026-11-16 | Expo Go 54 | — | API 46/46; UI pendente de ronda completa |

> Após a ronda em Expo Go: repetir §1–§8 em **TestFlight/Play Internal** (P6), porque
> áudio, deep links e permissões só se validam no binário real.
