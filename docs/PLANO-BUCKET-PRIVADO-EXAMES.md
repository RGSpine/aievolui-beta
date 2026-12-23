# Migração `patient-exams`: bucket público → privado + signed URL

> **Status:** IMPLEMENTADO no código (fases 1–5). Faltam apenas os passos de
> infraestrutura no Supabase (fase 6), que exigem credenciais do projeto.
> Referência legal: LGPD art. 6º, VII (segurança) e art. 46 (medidas técnicas
> aptas a proteger dados pessoais sensíveis de acessos não autorizados).

## 0. O que já está no código

| Arquivo | Papel |
|---|---|
| `src/lib/patient-exam-storage.ts` | **Único** módulo que fala com o bucket. Upload, signed URL (60 s), remoção, resolução de caminho legado, nome de download |
| `src/app/api/patient-exams/[examId]/file/route.ts` | Leitura autenticada (302 → signed URL) e `?download=1` (stream com `Content-Disposition: attachment`) |
| `src/app/api/document-share/route.ts` | Link de WhatsApp de 60 dias → signed URL de 60 s |
| `prisma/migrations/20261119190000_patient_exam_storage_path` | Coluna `storage_path` (aditiva) |
| `scripts/backfill-patient-exam-storage-path.ts` | Backfill idempotente (`npm run backfill:patient-exam-storage`) |
| `src/lib/patient-exam-storage.test.ts` | 12 testes (parsing, traversal, nome de download) |

Execução dos testes: `node --require ./scripts/shims/register-server-only.cjs --import tsx --test src/lib/patient-exam-storage.test.ts`

## 1. O que muda, em uma linha

O arquivo sai de `storage/v1/object/public/...` (URL estática) e passa a ser servido por
`/api/patient-exams/[examId]/file`, que valida a sessão, confere o escopo do paciente e devolve um
`302` para uma **signed URL de 60 segundos**.

## 2. Inventário do que toca o bucket

| Arquivo | Uso hoje | Ação |
|---|---|---|
| `src/app/actions/patient-exams.ts` | 3 uploads + `getPublicUrl` | Salvar `storagePath` em vez de URL pública; servir por proxy |
| `src/lib/document-share-link.ts` | valida prefixo de URL pública | Trocar validação de URL por validação de token |
| `src/app/api/patients/[patientId]/metrics/share/route.ts` | upload + `getPublicUrl` | mesmo tratamento |
| `src/app/actions/generated-documents.ts` | mesma pasta de exames | mesmo tratamento |
| `src/app/api/metrics/generate/route.ts` | upload de imagem de laudo | mesmo tratamento |
| `src/app/actions/evolution-download.ts`, `generate.ts` | PDFs de evolução em bucket público | avaliar na mesma onda |

## 3. Mudanças de schema (Prisma)

```prisma
model PatientExam {
  // ...
  storagePath String?   // caminho no bucket; null para registros legados
  // fileUrl mantido só durante a transição (backfill)
}
```

`storagePath` é a fonte da verdade. `fileUrl` deixa de ser escrito e é removido quando a migração
terminar.

## 4. Componentes novos

1. **`src/lib/patient-exam-storage.ts`** — encapsula o bucket: `uploadExam()`, `removeExam()`,
   `createSignedUrl(path, ttl)`, `pathFromLegacyUrl()`. Nenhum outro arquivo chama `.storage` direto.
2. **`/api/patient-exams/[examId]/file/route.ts`** — rota autenticada:
   - `getPatientAccessScope()` + checagem de que o exame pertence ao escopo (mesmo padrão de `deleteEvolution`);
   - `createSignedUrl(storagePath, 60)`;
   - `NextResponse.redirect(signed, 302)` com `Cache-Control: private, no-store`;
   - `enforceRateLimit` para impedir varredura de IDs.
3. **Componentes de UI** — trocar `href={exam.fileUrl}` por `href={\`/api/patient-exams/${exam.id}/file\`}`.

## 5. Compatibilidade com links compartilhados

O link de WhatsApp (`signPatientExamShareToken`, TTL de 60 dias) continua funcionando **sem** bucket
público: a rota `/api/patient-exams/[examId]/file` também aceita `?t=<token>` e valida o HMAC com
`DOCUMENT_SHARE_LINK_SECRET` antes de assinar. O `isPatientExamFileUrlTrusted()` deixa de validar
prefixo de URL pública e passa a exigir o bucket configurado + token válido.

## 6. Migração dos arquivos existentes (janela única — exige credenciais)

```bash
# 1) no Supabase Dashboard → Storage → patient-exams → "Make private"
#    (ou criar o bucket privado, se ainda não existir)

# 2) aplicar a migração do banco
npx prisma migrate deploy

# 3) copiar objetos mantendo o caminho
supabase storage cp --recursive ss:///patient-exams ss:///patient-exams-private

# 4) backfill: preencher storage_path a partir da fileUrl legada
npm run backfill:patient-exam-storage -- --dry-run   # conferir
npm run backfill:patient-exam-storage

# 5) validar: nenhum storage_path nulo entre os registros ativos
# 6) só então remover os objetos do bucket público
```

O script de backfill é idempotente: só preenche `storagePath` nulo, derivando do sufixo da URL
pública. O passo 6 só depois de `storagePath` cobrir 100% dos exames.

**Ordem importa:** se o bucket for tornado privado *antes* do backfill, registros antigos continuam
funcionando (o fallback lê a `fileUrl` legada e extrai o caminho), mas qualquer registro que perca a
`fileUrl` fica ilegível. Se o backfill rodar *antes*, nada quebra em nenhuma ordem.

## 7. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Link antigo de exame já compartilhado para de abrir | Manter redirecionamento de compatibilidade por 60 dias (mesmo TTL do token) |
| Vazamento por logs de signed URL | TTL curto (60 s) + `no-store`; não logar a URL assinada |
| Custo de egress dobral | Signed URL do Supabase não gera tráfego pelo Vercel; o `302` é mínimo |
| Cache de CDN servindo arquivo privado | `Cache-Control: private` na rota de proxy |
| Exclusão de paciente não apagar arquivo | `removeExam()` no `deletePatient` (hoje só o registro é apagado) |

## 8. Critérios de aceite

- `curl` na URL antiga (`/object/public/patient-exams/...`) retorna **400/403**, não o arquivo.
- Nenhum `getPublicUrl` no código (`grep -r getPublicUrl src/ | grep patient-exams` vazio).
- Profissional de outro tenant recebendo `examId` de terceiro → `403`.
- Link de WhatsApp de 60 dias abre o exame.
- Excluir paciente remove os objetos do bucket (não só as linhas).
