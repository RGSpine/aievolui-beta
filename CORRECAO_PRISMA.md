# 🔧 Correção do Erro do Prisma Client

> ⚠️ **Documento histórico — receita pontual, não é referência de setup.**
>
> Este arquivo registra como foi resolvido um erro específico de "Cannot find module .../runtime/library.js" do `@prisma/client`. Para o setup atual e troubleshooting de Prisma, ver:
> - `README.md` (Node 20, scripts, Prisma)
> - `docs/PRISMA-MIGRATE-DRIFT.md` (drift e `db push`)
> - `docs/SUPABASE-DB-TROUBLESHOOTING.md` (conexão com Supabase)

## 📋 Diagnóstico

### Problema Identificado:
1. ❌ `@prisma/client` estava em `devDependencies` (deveria estar em `dependencies`)
2. ✅ Versões sincronizadas: `prisma` e `@prisma/client` ambos em `^7.2.0`
3. ✅ `src/lib/prisma.ts` está correto (usa `globalThis` para singleton)
4. ✅ `src/auth.ts` importa corretamente de `@/lib/prisma`

## 🛠️ Comandos de Correção

Execute os seguintes comandos **na ordem**:

### 1. Limpar Cache e Node Modules
```bash
# Parar o servidor de desenvolvimento se estiver rodando (Ctrl+C)

# Remover node_modules e lock files
rm -rf node_modules
rm -rf .next
rm -f package-lock.json
rm -f yarn.lock
rm -f pnpm-lock.yaml
```

### 2. Limpar Cache do Prisma
```bash
# Remover o Prisma Client gerado
rm -rf node_modules/.prisma
rm -rf node_modules/@prisma/client
```

### 3. Reinstalar Dependências
```bash
# Instalar todas as dependências novamente
npm install
```

### 4. Regenerar Prisma Client
```bash
# Gerar o Prisma Client baseado no schema atual
npx prisma generate
```

### 5. Verificar Instalação
```bash
# Verificar se o Prisma Client foi gerado corretamente
npx prisma validate
```

### 6. Reiniciar Servidor
```bash
# Iniciar o servidor de desenvolvimento
npm run dev
```

## ✅ Alterações Realizadas

### `package.json`
- ✅ Movido `@prisma/client` de `devDependencies` para `dependencies`
- ✅ Versões mantidas sincronizadas (`^7.2.0`)

### `src/lib/prisma.ts`
- ✅ Já está correto (usa `globalThis` para prevenir múltiplas instâncias)

### `src/auth.ts`
- ✅ Já está correto (importa `prisma` de `@/lib/prisma`)

## 🔍 Verificação Pós-Correção

Após executar os comandos, verifique:

1. ✅ O servidor inicia sem erros
2. ✅ O login com Google funciona
3. ✅ Não há erros de "Cannot find module" no console

## 📝 Notas Importantes

- **Por que `@prisma/client` deve estar em `dependencies`?**
  - O Prisma Client é usado em **runtime** (não apenas em desenvolvimento)
  - Ele precisa estar disponível quando a aplicação está rodando em produção

- **Por que limpar o cache?**
  - O erro "Cannot find module .../runtime/library.js" indica que o binário do Prisma está corrompido ou desatualizado
  - Limpar e regenerar garante que o cliente está sincronizado com o schema

## 🚨 Se o Problema Persistir

Se após executar todos os comandos o erro ainda ocorrer:

1. Verifique se o `DATABASE_URL` está configurado corretamente no `.env.local`
2. Execute `npx prisma db pull` para sincronizar o schema com o banco
3. Verifique a versão do Node.js — o projeto exige **Node ≥ 20.9** (ver `.nvmrc` e `scripts/with-nvm-node.sh`).

