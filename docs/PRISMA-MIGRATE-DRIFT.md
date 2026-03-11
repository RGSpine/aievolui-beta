# Prisma: drift e como aplicar a tabela RemarketingContact

## O que é drift?

Quando o Prisma avisa **"Drift detected"**, significa que o estado real do banco não bate com o histórico de migrations (por exemplo: alterações feitas fora do Prisma ou migrations aplicadas em outra ordem).

## Não use `prisma migrate reset`

O comando **`prisma migrate reset`** apaga todos os dados do banco. Use apenas se for ambiente de desenvolvimento vazio e você quiser recriar tudo do zero.

## Aplicar só a tabela RemarketingContact (sem perder dados)

Para criar apenas a tabela `RemarketingContact` no banco atual, sem mexer no histórico de migrations:

```bash
npx prisma db push
```

Isso compara o `schema.prisma` com o banco e aplica só o que falta (a nova tabela). **Nenhum dado é apagado.**

Depois, gere o client se precisar:

```bash
npx prisma generate
```

## Se no futuro quiser alinhar o histórico de migrations

Em desenvolvimento, se quiser que o histórico de migrations fique alinhado com o banco (por exemplo, depois de um clone novo do projeto), a opção mais limpa costuma ser:

1. Fazer backup do banco.
2. Rodar `prisma migrate reset` **só em um banco de desenvolvimento vazio/clonado** para recriar tudo a partir das migrations.

Em produção, use sempre `prisma migrate deploy` (não `migrate reset`).
