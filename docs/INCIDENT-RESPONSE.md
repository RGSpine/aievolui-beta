# Plano de resposta a incidentes (mínimo) - AI.Evolui

Documento mínimo para orientar a resposta em caso de vazamento de dados ou incidente de segurança (LGPD).

## 1. Quem age

- Responsável técnico: quem mantém o projeto e tem acesso ao Supabase, Vercel e repositório.
- Responsável pela comunicação: definir quem fala com usuários afetados e, se necessário, com a ANPD.

## 2. Em caso de suspeita de vazamento de dados

1. Confirmar o fato: verificar logs (Vercel, Sentry, Supabase) e identificar quais dados, de quais usuários e por qual causa.
2. Conter o vazamento: revogar acessos ou credenciais comprometidas; corrigir a falha (deploy ou rollback).
3. Registrar: anotar data, tipo de dado exposto, número de afetados e medidas tomadas.
4. Comunicar aos afetados (LGPD): se houver risco relevante, comunicar de forma clara o que aconteceu e o que foi feito, em prazo razoável.
5. Notificação à ANPD: se o incidente exigir notificação à autoridade, preparar e enviar conforme orientações da ANPD.

## 3. Contatos úteis

- Supabase: Dashboard e suporte em supabase.com.
- Vercel: suporte no dashboard.
- ANPD: anpd.gov.br para orientações sobre notificação de incidentes.

## 4. Checklist pós-incidente

- Credenciais e chaves rotacionadas.
- Senhas ou sessões dos afetados invalidadas ou usuários orientados a trocar senha.
- Correção em produção e rollback se aplicável.
- Revisar logs e Sentry para não vazar PII em mensagens de erro.
- Atualizar este documento com o que faltou ou funcionou bem.

Revisar e detalhar conforme o projeto e a equipe crescerem.
