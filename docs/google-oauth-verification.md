# Google OAuth — verificação e submissão (AI.Evolui)

Documento interno para copiar textos no Google Cloud Console.  
**URL pública da política de privacidade:** https://www.aievolui.com.br/privacidade  
**URL dos termos:** https://www.aievolui.com.br/terms  
**Domínio autorizado:** `aievolui.com.br` / `www.aievolui.com.br`

---

## Justificativas dos escopos (Data access)

### openid, email, profile

**Finalidade:** Identificar qual conta Google foi ligada ao profissional na AI.Evolui e associar tokens OAuth à conta correta.  
**Dados:** Nome, e-mail e identificador Google da conta autorizada.  
**Necessidade:** Sem estes escopos não é possível completar OAuth nem guardar a ligação de forma segura.

### https://www.googleapis.com/auth/calendar.events

**Finalidade:** Sincronização opcional de marcações de consulta entre a agenda profissional na AI.Evolui e o Google Agenda do profissional (calendário principal).  
**Operações:** Criar, atualizar e remover eventos quando o profissional cria/edita/cancela consultas; importar eventos com hora definida quando o profissional solicita sync.  
**Dados no evento:** Título (ex. "Consulta — Nome"), início/fim, fuso horário, descrição "AI.Evolui". Não enviamos prontuário ou conteúdo clínico detalhado.  
**Necessidade:** Funcionalidade explícita "Conectar Google" / "Importar do Google" / "Sincronizar tudo" na área Agenda.

### https://www.googleapis.com/auth/drive.file

**Finalidade:** Permitir que o profissional guarde PDFs gerados pela AI.Evolui (evoluções/documentos) na pasta "EvoluAI" do seu Google Drive.  
**Operações:** Criar pasta se não existir; upload de PDFs criados pela app.  
**Limitação:** Escopo restrito — apenas ficheiros criados/abertos pela aplicação, não acesso ao Drive completo.  
**Necessidade:** Backup/exportação de documentos clínicos para o Drive do profissional, quando solicitado.

---

## Checklist manual — Google Cloud Console

1. **Google Auth Platform → Branding**
   - Nome da app: AI Evolui
   - E-mail de suporte: contato.ai.evolui@gmail.com (ou suporte@aievolui.com.br)
   - Logo da app
   - Domínios autorizados: `aievolui.com.br`
   - Link política de privacidade: `https://www.aievolui.com.br/privacidade`
   - Link termos: `https://www.aievolui.com.br/terms`
   - Página inicial: `https://www.aievolui.com.br`

2. **Verificação de domínio** (se solicitado): seguir wizard no Branding.

3. **Data access:** colar justificativas acima por scope.

4. **Utilizadores de teste** (enquanto em Testing): adicionar Gmail de cada tester.

5. **Central de verificação → Submit for verification**
   - URL app: https://www.aievolui.com.br
   - Privacy policy: https://www.aievolui.com.br/privacidade
   - Vídeo demo (YouTube não listado ou Drive link)
   - Conta de teste para revisor (e-mail/senha ou instruções)

6. **Deploy:** garantir que `/privacidade` está em produção antes de submeter.

7. **Após aprovação:** Publishing status → **In production**.

---

## Roteiro do vídeo demo (2–3 minutos)

Gravar em **produção** (preferível) ou local com legenda explicando ambiente de teste.

| Tempo | Cena | Narração / ação |
|-------|------|-----------------|
| 0:00 | Abrir https://www.aievolui.com.br | "AI.Evolui — plataforma para profissionais de saúde." |
| 0:15 | Login com conta de teste | "Login com e-mail e senha." |
| 0:30 | Dashboard → Agenda | "Área de agenda profissional." |
| 0:45 | Clicar **Conectar Google** | "Integração opcional; o profissional autoriza a conta Google." |
| 1:00 | Tela de consentimento Google | Mostrar scopes: Calendar events, Drive file, email, profile. Aceitar. |
| 1:20 | Badge **Ligado** na agenda | "Ligação confirmada." |
| 1:35 | Criar marcação manual (paciente + horário) | "Nova consulta na AI.Evolui." |
| 1:50 | Abrir calendar.google.com (mesma conta) | Mostrar evento criado — título e horário, sem dados clínicos sensíveis. |
| 2:05 | Editar horário na AI.Evolui | Mostrar atualização no Google Calendar. |
| 2:20 | (Opcional) Gerar PDF / enviar Drive | "Drive.file — só ficheiros criados pela app na pasta EvoluAI." |
| 2:35 | myaccount.google.com/permissions | "Revogação a qualquer momento." |
| 2:45 | Encerrar | "Dados Calendar limitados a agendamento; prontuário permanece na AI.Evolui." |

**Dicas:** resolução 1080p, cursor visível, sem dados reais de pacientes (usar nomes fictícios). Áudio claro em pt-BR.

---

## Enquanto aguarda verificação

- Manter app em **Testing** + **utilizadores de teste** para continuar desenvolvimento.
- Não partilhar Client Secret publicamente.
- Vercel: mesmas variáveis `AUTH_GOOGLE_*` e `AUTH_URL=https://www.aievolui.com.br` em Production.
