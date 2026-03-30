# Evoluai (AI.Evolui)

App Next.js para evoluções clínicas com IA, Prisma (PostgreSQL) e Supabase (Auth + Storage).

## Começar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

Variáveis de ambiente: use um `.env` local com `DATABASE_URL`, chaves Supabase, etc. (não commitar segredos).

---

## Supabase Storage: Pasta de Exames (`patient-exams`)

A **Pasta de Exames** (plano PRO) grava arquivos no bucket **`patient-exams`** e persiste metadados na tabela Prisma `PatientExam`. **Upload e exclusão** são feitos **somente no servidor** com `SUPABASE_SERVICE_ROLE_KEY` (cliente Supabase admin), que **ignora RLS** no Storage.

A UI e o README assumem **URLs públicas** (`getPublicUrl`) para abrir/baixar arquivos nas abas do navegador. Isso exige política de **SELECT** compatível com leitura pública dos objetos desse bucket (ou bucket marcado como público no painel, conforme a versão do Supabase).

### 1. Criar o bucket

1. Supabase Dashboard → **Storage** → **New bucket**.
2. Nome: **`patient-exams`**.
3. Se quiser o mesmo modelo do código atual: marque **Public bucket** (objetos acessíveis via URL pública `.../object/public/patient-exams/...`).

**Segurança:** quem tiver o link completo pode baixar o arquivo; não há listagem pública no app. Para restringir leitura, use bucket **privado** e altere o backend para **signed URLs** em vez de `getPublicUrl`.

### 2. Políticas RLS em `storage.objects`

O Storage do Supabase usa a tabela `storage.objects` com RLS. A **service role** continua podendo inserir/atualizar/remover independentemente das políticas abaixo; elas protegem contra uso da **anon key** ou **JWT autenticado no browser** para escrita indevida.

No **SQL Editor**, execute (ajuste os nomes se já existirem políticas equivalentes):

```sql
-- Leitura pública dos objetos deste bucket (alinhado a URLs públicas no app)
CREATE POLICY "patient_exams_select_public"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'patient-exams');

-- Bloquear INSERT pelo cliente (anon + authenticated). Upload só no servidor com service role.
CREATE POLICY "patient_exams_no_insert_client"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (false);

-- Bloquear UPDATE pelo cliente
CREATE POLICY "patient_exams_no_update_client"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (false);

-- Bloquear DELETE pelo cliente
CREATE POLICY "patient_exams_no_delete_client"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (false);
```

Se o painel já tiver criado uma política de leitura pública ao marcar o bucket como público, **não duplique** `SELECT`; mantenha uma única política de leitura coerente com o seu modelo (público vs. privado + signed URLs).

### 3. Variáveis de ambiente relacionadas

| Variável | Uso |
|----------|-----|
| `SUPABASE_URL` | URL do projeto. |
| `SUPABASE_SERVICE_ROLE_KEY` | Só no servidor: upload/delete no Storage. **Nunca** no cliente. |
| `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sessão no app; não é usada para escrita na Pasta de Exames. |

### 4. Tabela `PatientExam` (Prisma / Postgres)

O acesso aos registros é feito **via Prisma nas Server Actions** (Next.js), com checagem de `userId` do paciente. **RLS no Postgres** para `PatientExam` é opcional; se você expuser o mesmo banco ao PostgREST no futuro, aí sim convém definir políticas por `auth.uid()` alinhadas ao seu modelo.

### 5. Content Security Policy (CSP)

O `next.config.ts` já inclui `img-src` para `https://*.supabase.co`, permitindo miniaturas de imagens hospedadas no projeto Supabase.

---

## Deploy

Veja a [documentação de deploy do Next.js](https://nextjs.org/docs/app/building-your-application/deploying) (ex.: Vercel).
