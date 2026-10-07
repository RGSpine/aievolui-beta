# Cron externo — só push notifications

No plano **Hobby**, a Vercel só permite 1 execução/dia por cron. Os digests matinais (agenda do dia + pontos de ação) rodam com o cron nativo às **08:00 BRT** (`0 11 * * *` UTC em `vercel.json`).

Para lembretes de agenda **no mesmo dia / ~1h antes**, use um scheduler externo batendo **apenas** esta rota (não altere os outros crons da Vercel):

```http
GET https://www.aievolui.com.br/api/cron/push-notifications
Authorization: Bearer <CRON_SECRET>
```

## Opção recomendada: GitHub Actions

Workflow versionado: [`.github/workflows/push-notifications-cron.yml`](../.github/workflows/push-notifications-cron.yml) (`*/30 * * * *` + `workflow_dispatch`).

Secrets/vars no repositório GitHub:

| Nome | Onde | Valor |
|------|------|--------|
| `CRON_SECRET` | Actions secret | Mesmo valor da Vercel Production |
| `APP_URL` (opcional) | Actions variable | `https://www.aievolui.com.br` |

## Smoke rápido

```bash
# Chave pública exposta (deve 200)
curl -sS "https://www.aievolui.com.br/api/push/vapid-public-key"

# Cron autenticado (não imprima o secret)
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "https://www.aievolui.com.br/api/cron/push-notifications"
```

Resposta esperada com VAPID ok: `{ "ok": true, "actionDigests": N, "agendaDayDigests": N, "appointmentReminders": M }`.  
Sem VAPID: `{ "ok": true, "skipped": true, "reason": "vapid_not_configured" }`.

## Kinds (dedupe)

| Kind | Quando | Conteúdo |
|------|--------|----------|
| `agenda_day_digest` | ~08h BRT | Lista `HH:mm Nome` das marcações `SCHEDULED` do dia |
| `action_item_digest` | ~08h BRT | Linhas `Paciente: ação` pendentes |
| `appointment_reminder` | Janelas 24h / 2–4h / ~1h | Nome via `appointmentPatientDisplayName` (Google Sync prioriza `title`) |
| `action_item_new` | Ao salvar evolução | `Novo ponto de ação — {paciente}` |
| `appointment_backfill` | Ao ativar push | Resumo das próximas marcações |

## Notas

- Os digests (`actionDigests`, `agendaDayDigests`) só incrementam quando `hourBrt === 8` no servidor.
- Lembretes de agenda usam dedupe (`appointment:{id}:24h|soon|1h`) — reexecutar o cron não reenvia a mesma janela.
- Agenda do dia: dedupe `agenda:day:{yyyy-MM-dd}`.
- Nomes na push usam o mesmo rótulo da grade (`appointmentPatientDisplayName`) — evita paciente fantasma Google (ex.: “Ariel”) quando o card mostra o título (ex.: “Bruna”).
- Não remova o cron da Vercel: ele continua cobrindo o digest às 08h BRT mesmo se o Actions falhar um dia.
- iOS: push só funciona com PWA adicionada à tela inicial.
