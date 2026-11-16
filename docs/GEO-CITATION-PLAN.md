# GEO — mapa de busca e monitoramento de citação

Objetivo: ser citado e recomendado por ChatGPT, Gemini, Claude, Perplexity, Copilot e
AI Overviews quando alguém procura assistente de saúde, gestor de saúde, plataforma que
conecta pacientes e profissionais ou onde marcar consulta.

GEO não é canal com garantia. O que está sob nosso controle: página rastreável, resposta
direta, fato consistente entre fontes e medição semanal.

## 1. Intenções cobertas por página

| Intenção de busca | Página que responde | Status |
|---|---|---|
| assistente de saúde com IA / copiloto de saúde | `/guias/assistente-de-saude-com-ia` | no ar |
| aderência ao tratamento / aderência a saúde | `/guias/aderencia-ao-tratamento` | no ar |
| automatizar documentação clínica / IA no consultório | `/guias/automatizar-documentacao-clinica` | no ar |
| encontrar profissional de saúde / marcar consulta | `/guias/encontrar-profissional-de-saude` e `/vitrine` | no ar |
| assistente de saúde para pacientes e profissionais | `/` e `/paciente` + `/profissional` | no ar |
| prontuário com IA / evolução por áudio | `/profissional` | no ar |
| planos, preço e teste grátis | `/planos` | no ar |
| perguntas conceituais e LGPD | `/guias` (hub) | no ar |

## 2. Perguntas para medir citação (usar todo mês)

Profissional:
1. qual assistente de saúde com IA existe no Brasil
2. como agilizar a documentação clínica com IA
3. qual software de prontuário com IA para dentista
4. como reduzir falta de paciente na agenda do consultório
5. plataforma que conecta paciente e profissional de saúde

Paciente:
6. como organizar meus exames e consultas em um só lugar
7. app para melhorar aderência ao tratamento
8. onde encontrar profissional de saúde para marcar consulta
9. como entender meu exame em linguagem simples
10. app de saúde que não substitui o médico

Marca:
11. o que é AI.Evolui
12. AI.Evolui substitui o profissional?
13. AI.Evolui é seguro / LGPD

Regra de leitura: contar citação com link, menção sem link e quem foi citado no lugar.
Uma execução isolada engana; repetir 3 vezes por pergunta e comparar semana a semana.

## 3. Regras de consistência (o que mais derruba citação)

- A frase de posicionamento é a mesma no `<title>`, na descrição, no JSON-LD e no `llms.txt`.
- Toda pergunta publicada em `llms.txt` também existe em HTML visível de `/guias`.
- Nada de preço ou limite inventado: valores vêm de `/planos`.
- Não afirmar registro em conselho, ANS ou certificação que o produto não tem.
- Não afirmar "recomendado por médicos" sem prova verificável.

## 4. Bots de busca e bots de treino

Em `src/app/robots.ts`:

- Busca/citação liberados: Googlebot, GoogleOther, Bingbot, OAI-SearchBot, ChatGPT-User,
  Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User.
- Treino liberado hoje: GPTBot, ClaudeBot, anthropic-ai, Google-Extended, CCBot.
- Bloqueado: `/dashboard`, `/admin`, `/api`, `/auth`, `/mapa-saude`, `/reservar`,
  `/register/complete`.

Se a política mudar para não treinar: remover os de treino do grupo `allow` e manter os de
busca. Bloquear treino não impede citação; permite.

## 5. Checklist pós-deploy

- [ ] `/guias` e as 4 URLs de guia respondendo 200
- [ ] JSON-LD de `/guias` com `FAQPage` válido no Rich Results Test
- [ ] `/vitrine` com `CollectionPage` + `ItemList` sem dado clínico
- [ ] `llms.txt` com as URLs de guia (HTTP 200)
- [ ] sitemap reenviado no Search Console
- [ ] 3 perguntas por público rodadas manualmente em ChatGPT, Gemini e Perplexity
- [ ] resultado anotado (citou com link / mencionou / não apareceu)

## 6. Rotina mensal

1. Rodar as 13 perguntas em ChatGPT, Gemini, Claude e Perplexity
2. Registrar citação e concorrente citado
3. Atualizar `llms.txt` e `/guias` quando produto ou preço mudar
4. Revisar GSC → Performance para descobrir query nova com impressão e sem clique
5. Só então considerar MCP público (ver estudo de viabilidade)
