-- Bucket de exames: público → privado (signed URL).
--
-- ADITIVA E NÃO DESTRUTIVA: nova coluna nullable. `file_url` NÃO é removida
-- nesta migração — ela é a única fonte do caminho para o backfill de
-- `storage_path` nos registros antigos. A remoção de `file_url` é um passo
-- posterior (ver docs/PLANO-BUCKET-PRIVADO-EXAMES.md, fase 6).
--
-- APÓS ESTA MIGRAÇÃO, rode `npm run backfill:patient-exam-storage` para
-- preencher `storage_path` a partir do sufixo da URL pública legada.
--
-- ANTES DE VIRAR A CHAVE: o bucket `patient-exams` precisa existir como
-- PRIVADO no Supabase Storage, com os objetos já copiados
-- (`supabase storage cp --recursive ss:///patient-exams ss:///patient-exams`).
-- Sem isso a Pasta de Exames fica sem leitura (o app falha fechado, não
-- aberto — nenhum dado vaza, mas o arquivo não abre).

ALTER TABLE "PatientExam" ADD COLUMN "storage_path" TEXT;
