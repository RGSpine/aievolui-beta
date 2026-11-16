# SEO + Analytics go-live — AI.Evolui

Checklist operacional pós-código. Canônico: **`https://www.aievolui.com.br`**.

Conversão principal (GA4): evento **`sign_up`** = cadastro / início do trial de 14 dias.  
CTAs: evento **`cta_click`** com parâmetro `placement` (ex.: `hero_register`).

Env (local `.env` + Vercel → Production/Preview):

```bash
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-FC3XQTDBLB
NEXT_PUBLIC_APP_URL=https://www.aievolui.com.br
```

Não commitar `.env`. O Measurement ID é público no browser (`NEXT_PUBLIC_`), mas mantenha o restante dos secrets fora do git.

---

## 0) Pré-requisitos de hospedagem

- [ ] Domínio canônico = `www.aievolui.com.br`
- [ ] Redirect **301/308** apex → www (`aievolui.com.br` → `www.aievolui.com.br`) — no repo: `vercel.json` `redirects`; confirme também em **Vercel → Project → Domains** que ambos os hosts apontam para o projeto e o apex redireciona
- [ ] Variável `NEXT_PUBLIC_GA_MEASUREMENT_ID` na Vercel (Production)
- [ ] Redeploy após setar a env

---

## 1) URLs a checar (HTTP 200) no canônico

Abra no browser (ou `curl -I`) **depois do deploy**:

- [ ] `https://www.aievolui.com.br/`
- [ ] `https://www.aievolui.com.br/sitemap.xml`
- [ ] `https://www.aievolui.com.br/robots.txt`
- [ ] `https://www.aievolui.com.br/llms.txt` (H1 + blockquote + Key claims + links markdown anotados)
- [ ] `https://www.aievolui.com.br/guias` e as 4 páginas `/guias/*` (GEO)
- [ ] `https://www.aievolui.com.br/vitrine` (ItemList JSON-LD)
- [ ] `https://www.aievolui.com.br/og-image.png`
- [ ] `https://www.aievolui.com.br/planos`
- [ ] `https://www.aievolui.com.br/register`

Confirme no `robots.txt` a linha:

`Sitemap: https://www.aievolui.com.br/sitemap.xml`

Se `/robots.txt` ou `/sitemap.xml` retornarem **403**, revise **Vercel Firewall / Bot Protection / Attack Challenge** — crawlers do Google precisam acessar essas URLs.

---

## 2) Google Search Console (propriedade já existe)

Propriedade atual: **Domínio** `aievolui.com.br` (cobre apex + www).

### 2.1 Enviar sitemap

1. Abra [Search Console → Sitemaps](https://search.google.com/search-console/sitemaps?resource_id=sc-domain%3Aaievolui.com.br)
2. Em **Adicionar um novo sitemap**, digite a URL **absoluta**:

   `https://www.aievolui.com.br/sitemap.xml`

   (Em propriedade Domínio, prefira a URL completa; se o campo aceitar só o path, use `sitemap.xml` **somente** se a URL absoluta falhar — e valide o status depois.)
3. Clique **Enviar**
4. Aguarde status **Sucesso** (pode levar minutos/horas)

### 2.2 Inspecionar URLs top

Use **Inspeção de URL** e peça indexação se elegível:

- [ ] `https://www.aievolui.com.br/`
- [ ] `https://www.aievolui.com.br/planos`
- [ ] `https://www.aievolui.com.br/register`
- [ ] `https://www.aievolui.com.br/como-baixar-app`
- [ ] `https://www.aievolui.com.br/privacidade`

### 2.3 Rich Results

- [ ] [Teste de resultados rich](https://search.google.com/test/rich-results) na home (Organization / SoftwareApplication / FAQ)
- [ ] Mesmo teste em `/planos` (Product / Offer)

---

## 3) Google Analytics 4

Stream: **AI.Evolui Web** · Measurement ID: **`G-FC3XQTDBLB`** · URL: `https://www.aievolui.com.br`

O aviso *“coleta de dados não está ativa”* some após deploy + **Aceitar medições** no banner LGPD + 1–2 page views.

### 3.1 Validar tag

1. Deploy com `NEXT_PUBLIC_GA_MEASUREMENT_ID`
2. Abra o site em janela anônima → **Aceitar medições**
3. GA4 → **Relatórios** → **Tempo real** — deve aparecer ≥1 usuário
4. Se não aparecer: DevTools → Network → filtro `gtag` / `collect` e confira CSP / bloqueadores

### 3.2 Marcar conversão principal (`sign_up`)

1. GA4 → **Admin** → **Exibição de dados** → **Eventos**
2. Aguarde `sign_up` aparecer (após um cadastro de teste com consentimento Aceitar) **ou**
3. **Admin** → **Eventos principais** → marque **`sign_up`** como evento principal / conversão
4. (Opcional) criar também conversão futura `purchase` / `begin_checkout` para receita

### 3.3 Vincular Search Console ↔ GA4

1. GA4 → **Admin** → **Vínculos de produtos** → **Search Console** → **Vincular**
2. Escolha a propriedade Domínio `aievolui.com.br` e o stream web
3. Confirme

### 3.4 Filtro de tráfego interno

1. GA4 → **Admin** → **Fluxos de dados** → stream web → **Configurar tag** / **Definir tráfego interno**
2. Regra: tipo **IP** = seu IP público (CIDR `/32` ou “IP igual a”)
3. **Admin** → **Filtros de dados** → filtro **Internal Traffic** → status **Ativo**
4. Aguarde propagação (pode levar 24–48h para relatórios padrão; Tempo real ainda pode mostrar)

---

## 4) Bing Webmaster Tools

- [ ] [Bing Webmaster](https://www.bing.com/webmasters) → **Importar do Google Search Console**
- [ ] Enviar o mesmo sitemap: `https://www.aievolui.com.br/sitemap.xml`

---

## 5) Performance (PSI)

Meta: **LCP &lt; 2.5s** no mobile (home).

- [ ] [PageSpeed Insights](https://pagespeed.web.dev/) — mobile em `/`
- [ ] PSI mobile em `/planos`
- [ ] Conferir LCP (hero), CLS, INP
- [ ] Hero já usa `next/image` + `priority` só no LCP

---

## 6) Checklist 7 dias

- [ ] GSC: sitemap sem erro; cobertura sem pico de “bloqueado por robots”
- [ ] GSC: Performance — impressões/cliques na home e `/planos`
- [ ] GA4 Tempo real / Aquisição — page views e `sign_up` / `cta_click`
- [ ] Confirmar redirect apex→www (teste: abrir `https://aievolui.com.br/`)
- [ ] Revisar 403 em sitemap/robots se houver queda de descoberta

## 7) Rotina mensal

- [ ] GSC Performance + páginas com queda
- [ ] GSC Indexação → páginas com erro / excluídas
- [ ] GA4: eventos principais (`sign_up`), funil CTA → register
- [ ] Atualizar `llms.txt` se URLs públicas mudarem
- [ ] PSI spot-check home + planos

---

## Referência rápida — o que o código já faz

| Artefato | Caminho |
|----------|---------|
| Canônico / marca | `src/lib/seo/site-config.ts` |
| Sitemap | `src/app/sitemap.ts` + `src/lib/seo/public-routes.ts` |
| robots.txt | `src/app/robots.ts` |
| llms.txt | `public/llms.txt` |
| JSON-LD | `src/lib/seo/structured-data.ts` |
| GA4 + consentimento | `src/components/analytics/*`, `src/lib/analytics/ga.ts` |
| Redirect apex→www | `vercel.json` |

**LGPD:** banner “Aceitar medições / Recusar”; GA só carrega se `granted` em `localStorage` (`aievolui_analytics_consent`).
