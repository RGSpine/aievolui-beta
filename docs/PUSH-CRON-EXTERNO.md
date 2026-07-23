# Cron externo — só push notifications

No plano **Hobby**, a Vercel só permite 1 execução/dia por cron. O digest matinal de Pontos de Ação roda com o cron nativo às **08:00 BRT** (`0 11 * * *` UTC em `vercel.json`).

Para lembretes de agenda **no mesmo dia / ~1h antes**, use um scheduler externo batendo **apenas** esta rota (não altere os outros crons da Vercel):

```http
GET https://www.aievolui.com.br/api/cron/push-notifications
Authorization: Bearer <CRON_SECRET>
```

## Opção recomendada: GitHub Actions

Crie `.github/workflows/push-notifications-cron.yml` (após merge do ajuste de digest):

```yaml
name: Push notifications cron

on:
  schedule:
    # A cada 30 min (UTC). Ajuste se quiser 15 min.
    - cron: "*/30 * * * *"
  workflow_dispatch:

jobs:
  dispatch:
    runs-on: ubuntu-latest
    steps:
      - name: Call push cron
        env:
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
          APP_URL: ${{ vars.APP_URL || 'https://www.aievolui.com.br' }}
        run: |
          set -euo pipefail
          code=$(curl -sS -o /tmp/push-cron.json -w "%{http_code}" \
            -H "Authorization: Bearer ${CRON_SECRET}" \
            "${APP_URL}/api/cron/push-notifications")
          cat /tmp/push-cron.json
          test "$code" = "200"
```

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

Resposta esperada com VAPID ok: `{ "ok": true, "actionDigests": N, "appointmentReminders": M }`.  
Sem VAPID: `{ "ok": true, "skipped": true, "reason": "vapid_not_configured" }`.

## Notas

- O digest (`actionDigests`) só incrementa quando `hourBrt === 8` no servidor.
- Lembretes de agenda usam dedupe (`appointment:{id}:24h|soon|1h`) — reexecutar o cron não reenvia a mesma janela.
- Não remova o cron da Vercel: ele continua cobrindo o digest às 08h BRT mesmo se o Actions falhar um dia.
- iOS: push só funciona com PWA adicionada à tela inicial.
