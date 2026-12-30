# Bucket `patient-exams` privado + signed URLs (dez/2026)

Objetivo: tirar do ar o acesso público aos exames/documentos do paciente (dados de
saúde, LGPD art. 11 e 46). Toda leitura passa a ser mediada por endpoint
autenticado que emite signed URL de 60 s.

## Como funciona agora

| Camada | Antes | Depois |
|---|---|---|
| Upload | bucket público, `fileUrl` = URL pública | bucket privado, `storagePath` + serviço único `src/lib/patient-exam-storage.ts` |
| Web (Pasta de Exames) | `<img src={fileUrl}>` direto | `/api/patient-exams/[examId]/file` (cookie de sessão) |
| App mobile | `Linking.openURL(fileUrl)` | `fileUrlWithToken` → mesmo endpoint com `?access_token=` |
| Download | — | `?download=1` → signed URL já com `Content-Disposition: attachment` |
| API v1 | `fileUrl` = URL pública | `fileUrl` = endpoint autenticado; **novo** `fileUrlWithToken` (aditivo, contrato preservado) |

- Sem sessão/plano/permissão → 401/403, nunca o arquivo.
- Escopo do paciente verificado (`buildPatientScopeWhere` + `clinicalPatientWhere`).
- Signed URL de 60 s, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`.
- Rate limit `DOCUMENT_SHARE_REDIRECT_RATE_LIMIT` por e-mail.
- `resolveExamStoragePath()` tolera registros antigos sem `storagePath` (extrai do
  sufixo da URL pública legada) — nada quebra durante a transição.

## Checklist de ativação (manual, Supabase Dashboard)

1. **Copiar objetos** para o bucket privado (se ainda houver duplicata/leitura pública):
   ```bash
   supabase storage cp --recursive ss:///patient-exams ss:///patient-exams
   ```
2. **Backfill do caminho** (idempotente):
   ```bash
   npm run backfill:patient-exam-storage
   ```
3. **Virar o bucket para privado**: Storage → `patient-exams` → Settings → *Make private*.
4. **Verificar** que não há mais objetos servidos por `/storage/v1/object/public/patient-exams/...`
   (deve responder 400/404).
5. **Smoke**: abrir a Pasta de Exames na web e no app, abrir um PDF, baixar um arquivo.
6. Respostas esperadas: `302 → signed URL`, arquivo lista; após ~60 s a URL do redirect
   deixa de funcionar (renove recarregando).

> Falha fechada: se o bucket não existir/estiver privado sem objeto, a UI mostra
> "Arquivo indisponível" — nenhum dado vaza.

## Riscos residuais

- `PatientExam.fileUrl` (legado público) permanece na tabela até a fase 6 do plano
  (`docs/PLANO-BUCKET-PRIVADO-EXAMES.md`). Não é mais servida; remover num PR
  futuro, depois do backfill confirmado em produção.
- O endpoint aceita `?access_token=`. A URL é de uso único-ish (signed URL de 60 s
  no destino) e não é logada; ainda assim, prefira `Authorization` quando o cliente
  permitir.

## Logo da clínica

`uploadClinicLogoFromForm` centraliza o upload da logo em `actions/auth.ts`
(cadastro e completar-perfil): valida tipo/tamanho (`logoFileMetaSchema`, ≤ 2 MB,
PNG/JPEG/WebP/GIF), rate limit e sanitiza o nome do objeto — antes o nome ia cru
para o Storage. Bucket `images` continua público (apenas logos/avatar).
