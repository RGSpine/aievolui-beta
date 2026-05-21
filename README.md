# Evoluai (AI.Evolui)

App Next.js para evoluções clínicas com IA, Prisma (PostgreSQL) e Supabase (Auth + Storage).

## Requisitos

- **Node.js 20** (LTS). O repositório inclui `.nvmrc` com `20` para o [nvm](https://github.com/nvm-sh/nvm).

### Node 20 com nvm (Linux / WSL / macOS)

Se o comando `nvm` não existir, instale o nvm e use a versão indicada pelo projeto:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.4/install.sh | bash
# Feche e reabra o terminal, ou:
export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

cd /caminho/para/aievolui-beta
nvm install    # lê .nvmrc (20)
nvm use
node -v   # deve mostrar v20.x
```

Opcional: `nvm alias default 20` para novos terminais usarem Node 20 por defeito.

### Cursor / VS Code (integração de perfis)

- O workspace define o perfil de terminal **`bash (nvm + bashrc)`** (ver `.vscode/settings.json`), que usa **`.vscode/terminal-nvm-rc`**: carrega o **nvm** e depois o teu **`~/.bashrc`**, alinhando o terminal integrado com o Ubuntu/WSL.
- Os scripts **`dev`**, **`build`**, **`start`** e **`lint`** passam por **`scripts/with-nvm-node.sh`**, que carrega o nvm, corre `nvm use` (`.nvmrc`) e valida **Node ≥ 20.9** antes de executar o Next — assim `npm run dev` **não depende** do `node`/`npm` do sistema (`/usr/bin`, 18.x) quando o nvm está instalado.
- Se vires o erro do nvm sobre **`npm_config_prefix`**, corre `unset npm_config_prefix` no terminal ou remove definições globais que fixem prefix em `/usr/local` (o wrapper e o `terminal-nvm-rc` já tentam limpar isto).

## Começar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

Variáveis de ambiente: use um `.env` local com `DATABASE_URL`, chaves Supabase, etc. (não commitar segredos).

### App mobile (Expo)

O monorepo inclui `apps/mobile` (React Native / Expo) para publicação nas lojas. O web Next.js continua na raiz; o mobile consome as mesmas APIs com token Supabase (Bearer).

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env
npm run dev          # backend
npm run mobile:start # Expo
```

Arquitetura e roadmap: [docs/MOBILE-ARCHITECTURE.md](docs/MOBILE-ARCHITECTURE.md).

### Prisma e base de dados

- O **schema** está em `prisma/schema.prisma`; a **fonte de verdade do SQL versionado** é `prisma/migrations/`.
- **`DATABASE_URL`** aponta para PostgreSQL (pooler Supabase ou local; ver comentários no schema sobre `DIRECT_URL` para migrações).
- **Após `git pull` ou alterações ao schema:** `npx prisma generate`.
- **Aplicar migrações:** `npx prisma migrate deploy`. Para drift pontual, ver `docs/PRISMA-MIGRATE-DRIFT.md` (evitar misturar `db push` com migrações no mesmo ambiente sem acordo da equipa).
- O script `npm run db:sync` usa `prisma db push` — só quando esse modelo for intencional.

### Auditoria de dependências (`npm audit`)

Corre `npm audit` periodicamente. `npm audit fix` (sem `--force`) quando fizer sentido; **evita** `npm audit fix --force` sem rever o diff.

### Erros comuns no `npm run dev`

1. **`Node.js 18.x` / "version >=20.9.0 is required"` com nvm já instalado**  
   Em WSL/Ubuntu o `.bashrc` padrão faz `return` cedo em **shells não interativos**; se o bloco do **nvm** estiver **no fim** do ficheiro, o `npm` pode usar o Node do sistema (`/usr/bin/node`, 18.x). **Solução:** o bloco do nvm deve ficar **antes** desse `return`, ou garantir `nvm` em `~/.profile`; depois feche e reabra o terminal (ou `source ~/.bashrc`). Confirme com `which node` (deve ser `.../.nvm/...`) e `node -v` (≥ 20.9). No projeto: `nvm use` lê `.nvmrc`.

2. **`ChunkLoaderError` / falha ao carregar chunk `tailwind-merge` (Turbopack)**  
   O script `dev` usa **`next dev --webpack`** para alinhar com o build de produção (`next build --webpack`) e evitar bugs de carregamento de chunks no Turbopack. Se ainda vir erro antigo, pare o servidor, apague a pasta `.next` e rode `npm run dev` de novo.

3. **`Cannot redefine property: ethereum` no `/login`**  
   Isso vem de **extensões do Chrome** (carteiras Web3 como MetaMask/Rabby) que injetam `window.ethereum` antes do Next.js. Não é bug do app. **Solução:** use uma janela anônima sem extensões, desative temporariamente a carteira em `localhost`, ou outro perfil/navegador só para desenvolvimento.

---

## Supabase Storage: Pasta de Exames / Documentos (`patient-exams`)

O bucket **`patient-exams`** guarda ficheiros por paciente; os metadados ficam na tabela Prisma `PatientExam` (`source`: upload manual ou `AI_GENERATED`). **Upload e exclusão** são feitos **somente no servidor** com `SUPABASE_SERVICE_ROLE_KEY` (cliente Supabase admin), que **ignora RLS** no Storage.

- **Todos os planos (FREE, STARTER, PRO):** ver a aba **Exames / Documentos** no paciente, descarregar e apagar entradas; documentos gerados por IA (fluxo **Gerar documento** no dashboard) são gravados aqui. Plano **FREE:** até **5** documentos gerados por IA por mês (mês civil UTC).
- **Apenas PRO:** envio manual **Enviar arquivo** (PDF/imagem até 8 MB) na mesma aba; anexos de evolução para a pasta continuam condicionados ao PRO.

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
