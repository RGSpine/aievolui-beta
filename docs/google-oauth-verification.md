# Google OAuth — verificação e submissão (AI.Evolui)

Documento interno para copiar textos no Google Cloud Console.  
**URL pública da política de privacidade:** https://www.aievolui.com.br/privacidade  
**URL dos termos:** https://www.aievolui.com.br/terms  
**Domínio autorizado:** `aievolui.com.br` / `www.aievolui.com.br`

---

## Dois fluxos OAuth (sem Google Drive)

| Fluxo | Quando | Escopos |
|-------|--------|---------|
| **Login / cadastro parcial** | Entrar ou Cadastrar → Continuar com Google | `openid`, `email`, `profile` |
| **Agenda Google Calendar** | Dashboard → Agenda → Conectar Google | `openid`, `email`, `profile`, `calendar.events` |

**Não utilizamos** `drive.file` nem Google Drive API.

---

## Texto único (~1000 caracteres) — colar na verificação

Copie o bloco abaixo na caixa de justificativa do escopo sensível (`calendar.events`). Ajuste se o limite do formulário for diferente.

```
AI.Evolui é SaaS para profissionais de saúde no Brasil. Google OAuth em dois fluxos opcionais: (1) Login/cadastro: "Continuar com Google" em Entrar ou Cadastrar — apenas openid, email e profile para nome e e-mail; sem acesso ao Calendar. (2) Agenda: Dashboard → Agenda → Conectar Google — calendar.events para sincronizar consultas entre a agenda interna e o Google Agenda (primary). Criamos, atualizamos ou removemos eventos ao criar/editar/cancelar consultas; importamos eventos com horário se o profissional pedir sync. Nos eventos: título (ex. Consulta — nome), início/fim, fuso, descrição "AI.Evolui". Não enviamos prontuário, diagnósticos ou anexos. Tokens OAuth no servidor, ligados ao profissional; revogação em myaccount.google.com/permissions. Cumprimos a Google API Services User Data Policy (Limited Use).
```

---

## Justificativas por escopo (Data access)

### openid, email, profile

**Finalidade:** Login/cadastro parcial e identificação da conta Google ligada na Agenda.  
**Dados:** Nome, e-mail e identificador Google.  
**Necessidade:** Completar OAuth e associar tokens à conta correta do profissional.

### https://www.googleapis.com/auth/calendar.events

**Finalidade:** Sincronização opcional de marcações entre a agenda AI.Evolui e o Google Agenda (calendário principal).  
**Operações:** Criar, atualizar e remover eventos; importar eventos com hora quando o profissional solicita sync.  
**Dados no evento:** Título, início/fim, fuso, descrição "AI.Evolui". Sem prontuário ou conteúdo clínico.  
**Necessidade:** Botões "Conectar Google", "Importar do Google" e sincronização na área Agenda.

---

## Checklist — atualizar escopos no Google Cloud Console

1. **APIs e serviços → Biblioteca**
   - Manter **Google Calendar API** ativada.
   - **Google Drive API** pode ser desativada (não usamos mais).
   - **Gmail API** não é necessária para login OAuth.

2. **Google Auth Platform → Data access** (ou Tela de consentimento → Escopos)
   - Remover `https://www.googleapis.com/auth/drive.file` da submissão.
   - Manter apenas:
     - `openid`
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
     - `https://www.googleapis.com/auth/calendar.events`
   - Colar a justificativa do bloco de ~1000 caracteres acima para `calendar.events`.

3. **Branding** (sem alteração de escopo, mas conferir antes de submeter)
   - Política: `https://www.aievolui.com.br/privacidade`
   - Termos: `https://www.aievolui.com.br/terms`
   - Domínios: `aievolui.com.br`

4. **Credenciais OAuth → URIs de redirecionamento** (todas necessárias):
   ```
   https://<PROJECT_REF>.supabase.co/auth/v1/callback
   http://localhost:3000/auth/callback
   https://www.aievolui.com.br/auth/callback
   https://www.aievolui.com.br/api/auth/callback/google
   ```

5. **Utilizadores de teste** (enquanto em Testing): Gmail de cada tester.

6. **Deploy** `/privacidade` em produção antes de submeter.

7. **Após aprovação:** Publishing status → **In production**.

8. **Utilizadores que já conectaram com escopo antigo (Drive):** pedir **reconectar** em Agenda → Conectar Google para renovar tokens só com Calendar.

---

## Roteiro do vídeo demo (2–3 minutos)

Gravar em **produção** (https://www.aievolui.com.br) ou local com legenda "ambiente de teste".  
**1080p**, cursor visível, áudio claro em pt-BR, **nomes fictícios** de pacientes.

### Parte A — Login parcial com Google (~0:00–1:00)

| Tempo | Cena | Narração / ação |
|-------|------|-----------------|
| 0:00 | Abrir https://www.aievolui.com.br | "AI.Evolui — plataforma para profissionais de saúde." |
| 0:10 | Ir em **Cadastrar** ou **Entrar** | "Login opcional com Google." |
| 0:20 | Clicar **Continuar com Google** | "Só pedimos nome e e-mail para identificar a conta." |
| 0:35 | Tela de consentimento Google | Mostrar escopos básicos (perfil, e-mail). **Não** deve aparecer Drive. Aceitar. |
| 0:50 | `/register/complete` (se cadastro) ou dashboard | "Completamos profissão e dados no app; não acessamos Agenda ainda." |

### Parte B — Conectar Google Agenda (~1:00–2:45)

| Tempo | Cena | Narração / ação |
|-------|------|-----------------|
| 1:00 | Dashboard → **Agenda** | "Agenda profissional." |
| 1:10 | Clicar **Conectar Google** / Integrar com Google Agenda | "Integração separada e opcional." |
| 1:25 | Consentimento Google | Mostrar **Google Calendar** (calendar.events) + perfil/e-mail. Aceitar. |
| 1:40 | Badge **Ligado** na agenda | "Conta Google ligada à agenda." |
| 1:55 | Criar marcação (paciente fictício + horário) | "Nova consulta na AI.Evolui." |
| 2:10 | Abrir calendar.google.com (mesma conta) | Evento com título e horário — **sem** dados clínicos sensíveis. |
| 2:25 | Editar horário na AI.Evolui | Mostrar atualização no Google Calendar. |
| 2:35 | https://myaccount.google.com/permissions | "Revogação a qualquer momento." |
| 2:45 | Encerrar | "Prontuário permanece na AI.Evolui; Calendar só para agendamento." |

**Upload:** YouTube **não listado** ou link no formulário de verificação.  
**Conta de teste:** fornecer e-mail/senha (ou só Google tester) para o revisor repetir o fluxo.

---

## Enquanto aguarda verificação

- App em **Testing** + **utilizadores de teste**.
- Não partilhar Client Secret.
- Vercel: `AUTH_GOOGLE_*`, `AUTH_URL=https://www.aievolui.com.br`, variáveis Supabase.
