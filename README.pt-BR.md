# Evoluai (AI.Evolui)

> [Read this in English (README.md)](./README.md)

App Next.js para evoluções clínicas com IA, Prisma (PostgreSQL) e Supabase (Auth + Storage).

## Requisitos

- **Node.js 22** (o projeto fixa `>=22` em `package.json`, `.nvmrc` e CI). O repositório inclui `.nvmrc` com `22` para o [nvm](https://github.com/nvm-sh/nvm).

### Node 22 com nvm (Linux / WSL / macOS)

Se o comando `nvm` não existir, instale o nvm e use a versão indicada pelo projeto:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.4/install.sh | bash
# Feche e reabra o terminal, ou:
export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

cd /caminho/para/aievolui-beta
nvm install    # lê .nvmrc (22)
nvm use
node -v   # deve mostrar v22.x (ver .nvmrc)
```

Opcional: `nvm alias default 22` para novos terminais usarem Node 22 por defeito.

### Cursor / VS Code (integração de perfis)

- O workspace define o perfil de terminal **`bash (nvm + bashrc)`** (ver `.vscode/settings.json`), que usa **`.vscode/terminal-nvm-rc`**: carrega o **nvm** e depois o teu **`~/.bashrc`**, alinhando o terminal integrado com o Ubuntu/WSL.
- Os scripts **`dev`**, **`build`**, **`start`** e **`lint`** passam por **`scripts/with-nvm-node.sh`**, que carrega o nvm, corre `nvm use` (`.nvmrc`) e valida **Node ≥ 22** antes de executar o Next — assim `npm run dev` **não depende** do `node`/`npm` do sistema (`/usr/bin`, 18.x) quando o nvm está instalado.
- Se vires o erro do nvm sobre **`npm_config_prefix`**, corre `unset npm_config_prefix` no terminal ou remove definições globais que fixem prefix em `/usr/local` (o wrapper e o `terminal-nvm-rc` já tentam limpar isto).

## Começar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

Variáveis de ambiente: use um `.env` local com `DATABASE_URL`, chaves Supabase, etc. (não commitar segredos).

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

O bucket **`patient-exams` é PRIVADO**. O app não gera nem persiste URLs públicas
(`getPublicUrl` foi removido): toda leitura passa por um endpoint autenticado
(`/api/patient-exams/[examId]/file`) que valida sessão + autorização (profissional
dentro do escopo do tenant ou paciente titular `Patient.authUserId === sessão`)
e emite uma **signed URL de 60 s**. A entrega é registrada em
`PatientExamAccessLog` (quem, qual arquivo, quando).

### 1. Criar o bucket

1. Supabase Dashboard → **Storage** → **New bucket**.
2. Nome: **`patient-exams`**.
3. **Não** marque **Public bucket** (o bucket precisa ficar privado).

O SQL versionado em [`docs/supabase/patient-exams-private.sql`](./docs/supabase/patient-exams-private.sql)
garante `public = false` e remove qualquer policy de leitura pública legada.

### 2. Políticas RLS em `storage.objects`

O Storage do Supabase usa a tabela `storage.objects` com RLS. A **service role**
continua podendo inserir/atualizar/remover independentemente das políticas; as
policies abaixo apenas negam o acesso direto via **anon key** / JWT do browser
(o modelo é **deny-by-default**: sem policy permissiva, o objeto não é acessível).

No **SQL Editor**, execute o arquivo versionado acima (em vez de colar SQL solto).


### 3. Variáveis de ambiente relacionadas

| Variável | Uso |
|----------|-----|
| `SUPABASE_URL` | URL do projeto. |
| `SUPABASE_SERVICE_ROLE_KEY` | Só no servidor: upload/delete no Storage. **Nunca** no cliente. |
| `SUPABASE_ANON_KEY` | Sessão no servidor; não é usada para escrita na Pasta de Exames. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Opcional: rate limit distribuído (IA/login). Sem elas, o app usa limite em memória por instância. |

### 4. Tabela `PatientExam` (Prisma / Postgres)

O acesso aos registros é feito **via Prisma nas Server Actions** (Next.js), com checagem de `userId` do paciente. **RLS no Postgres** para `PatientExam` é opcional; se você expuser o mesmo banco ao PostgREST no futuro, aí sim convém definir políticas por `auth.uid()` alinhadas ao seu modelo.

### 5. Content Security Policy (CSP)

O `next.config.ts` já inclui `img-src` para `https://*.supabase.co`, permitindo miniaturas de imagens hospedadas no projeto Supabase.

---

## Deploy

Veja a [documentação de deploy do Next.js](https://nextjs.org/docs/app/building-your-application/deploying) (ex.: Vercel).
