# Onda 2 e 3 — WhatsApp (agente) e Comparador de preços por afiliados

Status: **terreno pronto** (`docs/COMMAND-BUS-ONDA-1.md`). Este documento define o que falta, em que ordem, com critérios de aceite e riscos.

Premissa de produto (decidida):

1. O cadastro **sempre** acontece no app (web ou mobile).
2. Depois do cadastro, a pessoa vincula o WhatsApp e conversa com o **agente AI.Evolui**.
3. Toda mensagem no WhatsApp é traduzida em um comando **idêntico** ao que o app executa — mesmo Command Bus, mesmos handlers, mesma autorização.
4. A plataforma **não vende** produto. Ela compara preços em marketplaces/farmácias parceiras e envia **links de afiliado**. Receita = comissão de afiliado.
5. Nada de controlado/antimicrobiano por afiliado (`allowPrescriptionMeds: false` permanece).

---

## Parte 1 — Onda 2: agente no WhatsApp

### 1.1 Modelo já existente
- `WhatsAppIdentity` (telefone ↔ conta), `PendingAction` (Confirmar / Ajustar / Descartar), `ChannelEnvelope`, `whatsappChannelRenderer`.

### 1.2 Entregáveis

| # | Entregável | Arquivo/área | Critério de aceite |
|---|---|---|---|
| 1 | Webhook de entrada `GET` (challenge) e `POST` | `src/app/api/channels/whatsapp/webhook/route.ts` | GET responde `hub.challenge` só com `WHATSAPP_VERIFY_TOKEN` correto; POST valida `X-Hub-Signature-256` com `WHATSAPP_APP_SECRET` (comparação timing-safe) |
| 2 | Idempotência | `src/lib/channels/whatsapp/inbound-ledger.ts` + tabela `ChannelInboundMessage` (`@@unique([channel, messageId])`) | Reentrega do mesmo `messageId` não duplica comando nem resposta |
| 3 | Resolução de identidade | `src/lib/channels/whatsapp/identity.ts` | Telefone não vinculado → resposta com link `wa.me` de vínculo; telefone vinculado → `CommandEnvelope` (`channel: "whatsapp"`, `subjectKind` derivado do perfil) |
| 4 | Orquestração | reuso de `dispatchCommand` / `runCommand` | 100% dos intents passam pelo registry; nenhum `if (channel === "whatsapp")` dentro de handler |
| 5 | Saída | `whatsappChannelRenderer` + envio Cloud API | Texto ≤ 4096 chars, botões Confirmar/Ajustar para `kind: "draft"`, sem markdown do app |
| 6 | Vínculo | tela `/mapa-saude/whatsapp` (web) gera código curto + `wa.me?text=` | Vínculo expira em 10 min, uso único, rate limit por conta |
| 7 | Áudio | download do media da Cloud API → mesmo pipeline do intake (`transcribe` + sanitização) | Áudio de 6 min processado igual ao app |
| 8 | R2 imediato | `system.emergency_r2` responde **antes** de qualquer LLM | Texto fixo de emergência com número 192/180 em < 2s |
| 9 | Janela de 24h | `src/lib/channels/whatsapp/window.ts` | Fora da janela, apenas template aprovado; nunca texto livre |
| 10 | Opt-out | palavra "parar" desativa envio proativo; "voltar" reativa | Grava em `WhatsAppIdentity.optOutAt` |

### 1.3 Env (todas server-only)
`WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `WHATSAPP_FAMILY_PHONE_NUMBER_ID`, `WHATSAPP_PRO_PHONE_NUMBER_ID`.

### 1.4 Riscos e mitigações
- **Conta de WhatsApp Business / Meta review**: começar com número de teste; templates pré-aprovados para "Nova atualização", "Confirmar ação", "Lembrete de vacina".
- **LGPD**: WhatsApp é canal de transporte; dado clínico não trafega em texto livre fora da janela. Logs de mensagem com retenção curta (30 dias) e hash do telefone.
- **Custo LLM**: mesmo guardrail do app (`enforceAiBillingRateLimit`), com chave `whatsapp:{phoneHash}`.

### 1.5 Ordem de implementação (5 PRs)
1. Webhook + assinatura + idempotência + endpoint de vínculo (sem LLM, só eco de `b2c.health_chat` stub).
2. Identidade + envelope + respostas operacionais R0 (cronograma/vacinas já prontas).
3. Drafts (PendingAction) com botões Confirmar/Ajustar/Descartar.
4. Áudio e mídia.
5. Janela 24h, templates, opt-out e observabilidade (métricas por intent).

---

## Parte 2 — Onda 3: comparador de preços por afiliados

### 2.1 Modelo já existente
`AffiliateProvider`, `searchAffiliateOffers`, `DEFAULT_AFFILIATE_PROVIDERS` (stubs), intent `commerce.compare_prices`, flag `AFFILIATE_COMPARE_ENABLED`.

### 2.2 Entregáveis

| # | Entregável | Critério de aceite |
|---|---|---|
| 1 | Normalizador de receita/lista | Extrai itens, dosagem, quantidade e princípio ativo; **nunca** envia receita inteira ou dados clínicos ao marketplace |
| 2 | Classificador de risco Anvisa | Controlado / antimicrobiano / uso restrito → item **excluído** e mensagem explicando o motivo |
| 3 | Provider Amazon (PA-API 5) | `AMAZON_ASSOCIATES_TAG` + `AMAZON_ACCESS_KEY`/`SECRET`; assinatura SigV4; cache 6h |
| 4 | Provider Mercado Livre | OAuth app + `MERCADO_LIVRE_AFFILIATE_ID`; cache 6h |
| 5 | Provider Shopee | `SHOPEE_AFFILIATE_ID` + assinatura; cache 6h |
| 6 | Provider farmácias | Integração por rede (ex.: catálogo público) ou deep link com parâmetro de afiliado |
| 7 | Ranking | Menor preço, depois frete estimado, depois reputação; empate por título |
| 8 | Render | 3–5 ofertas por item, com disclaimer obrigatório e link `rel="sponsored nofollow"` no web |
| 9 | Política de links | Um único domínio de redirecionamento (`/r/{offerId}`) → click logging + redirect 302 |
| 10 | Compliance | Página `/transparencia-afiliados` explicando comissão; nunca prometer preço |
| 11 | Feature flag | Ligar por plano (`plan-access-gates`) e por conta (beta) |

### 2.3 Env (server-only)
`AFFILIATE_COMPARE_ENABLED`, `AMAZON_ASSOCIATES_TAG`, `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY`, `AMAZON_PARTNER_TAG_REGION`, `MERCADO_LIVRE_AFFILIATE_ID`, `MERCADO_LIVRE_CLIENT_ID`, `MERCADO_LIVRE_CLIENT_SECRET`, `SHOPEE_AFFILIATE_ID`, `PHARMACY_AFFILIATE_ID`.

### 2.4 Riscos e mitigações
- **Meta Ads / WhatsApp Business Policy**: enviar link de marketplace é permitido; enviar preço de medicamento controlado não. O classificador corta antes.
- **Receita**: sempre "preço de referência no momento da busca"; data/hora no rodapé da mensagem.
- **Custo de API**: cache por `(principioAtivo, dosagem, quantidade)` com TTL 6h em Redis (já temos `src/lib/redis.ts`).

### 2.5 Ordem de implementação (4 PRs)
1. Normalizador + classificador + testes de exclusão (sem provider real).
2. Amazon (PA-API) atrás da flag.
3. Mercado Livre + Shopee.
4. Redirect `/r/{offerId}`, click log, página de transparência e gate por plano.

---

## Parte 3 — Sequência recomendada

1. Fechar agora: aplicar migration da Fase 4 (`npx prisma migrate deploy`) e subir Fases 2–4 em produção.
2. Onda 2, PRs 1–2 (webhook + identidade + R0). Isso já entrega valor real: "quais minhas vacinas?", "quando é a próxima consulta?" sem LLM.
3. Onda 3, PR 1 (normalizador + classificador) — independente do WhatsApp, pode rodar em paralelo.
4. Onda 2, PRs 3–5.
5. Onda 3, PRs 2–4.

### Status de implementação — Onda 2
- **PR 1 (entregue, `fa177a0` + fix `f3e949f`)**: webhook `GET`/`POST`, HMAC, ledger de idempotência, `WhatsAppIdentity`, código de vínculo `ABCD-1234` e tela `/mapa-saude/whatsapp`.
- **PR 2 (entregue)**: clique em Confirmar/Ajustar/Descartar resolve o `PendingAction` pelo Command Bus.
  - `src/lib/commands/pending-action-buttons.ts`: `parsePendingActionReplyId`, `buildPendingActionButtons`, `handlePendingActionReply` (confirma → `confirmAndApplyB2bPending` / `applyConfirmedB2cPending`; descarta → `discardPendingAction`; ajustar → pede novo texto sem gravar).
  - `src/lib/commands/handlers/b2c-draft.ts` + `handlers/b2c.ts`: handlers B2C agora honram `applyMode: "draft"` (antes gravavam direto, o que no WhatsApp aplicaria sem confirmação). O relato vira `PendingAction` e só é gravado no Confirmar.
  - `src/lib/channels/whatsapp/inbound.ts`: `replyId` interceptado antes de `resolveCommandIntent`; intenção registrada como `system.pending_confirm|adjust|discard`.
  - Testes: `src/lib/channels/whatsapp/pr2.test.ts` (9 casos) — rodar com `node --require ./scripts/shims/register-server-only.cjs --import tsx --test`.
- **PR 3 (entregue)**: envio real pela Cloud API, janela de 24h e confirmação pela UI.
  - `src/lib/channels/whatsapp/cloud-api.ts`: `sendWhatsappText` (com `context.message_id`), `sendWhatsappButtons` (interactive, ≤3 botões, corte de 256/20 chars), `downloadWhatsappMedia` (GET /{mediaId} → URL temporária, limite de bytes). Sem env: `{ sent: false }`, nunca lança.
  - `src/lib/channels/whatsapp/window.ts`: janela de 24h por telefone em Redis (TTL 25h). Sem Redis degrada para "aberta" — o envio falha visível em log em vez de nunca enviar.
  - `src/lib/channels/whatsapp/delivery.ts`: `renderForWhatsapp` (resolve draft → texto + botões) e `deliverRenderedReply` (rate limit `WHATSAPP_OUTBOUND_RATE_LIMIT` 30/min por telefone → janela → envio).
  - `src/lib/channels/whatsapp/inbound.ts`: `processWhatsappInboundMessage` (gera, não envia) + `processAndDeliverWhatsappMessage` (gera e envia). Separação garante que o ledger sobreviva a falha de rede no envio.
  - Mídia de entrada agora é **baixada** (`downloadWhatsappMedia`) e enviada ao handler como base64 — antes o envelope ia sem `data`.
  - `src/app/api/commands/confirm/route.ts`: confirma/descarta rascunho pela UI (`nonce` + `action` + `subjectKind`); payload congelado no banco, nunca vindo do cliente.
  - Migração `20261124230000_channel_reply_buttons`: `reply_buttons` (reentrega reenvia os botões) e `outbound_message_id` (auditoria).
  - Testes: `src/lib/channels/whatsapp/pr3.test.ts` (7 casos). Total do canal: 28 casos.
- **PR 4 (entregue)**: áudio e mídia.
  - `src/lib/channels/whatsapp/media.ts`: normalização de MIME. Áudio de voz chega como `audio/ogg; codecs=opus` (parâmetros quebravam a allowlist); aliases `audio/oga`, `audio/opus`, `audio/m4a`, `audio/aac`, `audio/x-wav`, `audio/mp3` mapeados para valores que `ALLOWED_B2C_AUDIO_MIME` aceita. Inferência por extensão quando a Meta omite `mime_type`.
  - `inbound.ts`: `normalizeMediaForHandler` aplicado antes de montar o envelope; mídia que não baixa recebe aviso explícito em vez de cair em "envie áudio ou imagem".
  - `handlers/b2c.ts`: relato com áudio acima de ~2 min passa a usar `transcribeLongConsultation` (janelas, com recalibração por tamanho); abaixo disso segue na passada única.
  - **Correção de segurança**: a validação de áudio usava `&&` em vez de `||` — um MIME `audio/qualquer-coisa` inventado passava direto. Agora exige `audio/*` **e** presença na allowlist.
  - Testes: `src/lib/channels/whatsapp/pr4.test.ts` (12 casos). Total do canal: 39 casos.
- **PR 5 (entregue)**: opt-out, números Família/Pro e observabilidade — fecha a Onda 2.
  - `src/lib/channels/whatsapp/opt-out.ts`: `parar`/`sair`/`stop` desativam envio proativo; `voltar`/`reativar`/`start` reativam. Processado **antes** da identidade, porque é a saída do canal e precisa de resposta mesmo com opt-out ativo. `parar de tomar o remédio` não é opt-out (padrão exige a mensagem inteira).
  - `src/lib/channels/whatsapp/numbers.ts`: Família vs Pro por `phone_number_id`. `WHATSAPP_CLOUD_PHONE_NUMBER_ID` legado cai em Família. Quando só há um número, ele atende os dois públicos em vez de não responder. Divergência de público não bloqueia: responde `system.audience_redirect` (o médico pode ter escrito no canal Família).
  - `src/lib/channels/whatsapp/metrics.ts`: contador por `intent` e por desfecho (`processed`/`failed`/`unlinked`/`duplicate`/`undelivered`) em Redis, TTL 40 dias, leitura por snapshot (`readWhatsappMetrics`).
  - `payload.ts`: extrai `value.metadata.phone_number_id`; a resposta sai **pelo mesmo número que recebeu**.
  - Migração `20261125010000_whatsapp_opt_out`: `WhatsAppIdentity.opt_out_at`.
  - Testes: `src/lib/channels/whatsapp/pr5.test.ts` (11 casos). Total do canal: 50 casos.

### Onda 2 — fechamento

Os 5 PRs estão implementados. O que **não** está aqui e depende de configuração/contrato externo:

- **Templates aprovados na Meta** para envio proativo (fora da janela de 24h). O código bloqueia o envio e registra `window_closed`; falta cadastrar e referenciar os templates ("Nova atualização", "Confirmar ação", "Lembrete de vacina").
- **`system.emergency_r2`**: o intent existe, mas o handler com texto fixo 192/180 não foi implementado. É o item de maior risco clínico pendente.
- **Opt-out no motor de envio proativo**: a flag é gravada e consultada por `isWhatsappOptedOut`, mas ainda não existe o job que dispara lembretes — quando existir, precisa chamar essa checagem.

### Critérios de sucesso das duas ondas
- Toda ação no WhatsApp produz efeito idêntico no app (mesma tabela, mesmo status).
- Nenhum dado clínico sai para marketplace; nenhum controlado é comparado.
- Link de afiliado sempre com disclaimer e comissão declarada.
- Tempo de resposta P50 < 3s para perguntas operacionais (R0) e < 12s quando há LLM.

### Arquivos-âncora
- Bus: `src/lib/commands/*`
- Canal: `src/lib/channels/*`
- Afiliados: `src/lib/commerce/affiliate/*`
- Estudo original: `docs/ESTUDO-ARQUITETURA-MATERNO-WHATSAPP-v2.1.md`
- Terreno Onda 1: `docs/COMMAND-BUS-ONDA-1.md`
