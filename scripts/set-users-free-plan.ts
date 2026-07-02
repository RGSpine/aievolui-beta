/**
 * Script para colocar todos os usuários no plano BASICO, com período inicial
 * em 01/03/2026 e renovação mensal (currentPeriodEnd = 01/04/2026).
 * Não altera configurações de admin (role, isBlocked, etc.).
 *
 * Executa na raiz do projeto (DATABASE_URL deve estar no .env ou no ambiente):
 *   npm run set-free-plan
 *   ou: npx tsx scripts/set-users-free-plan.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Fim do primeiro período: 01/03/2026 → 01/04/2026 (renovação em 1 mês) */
const PERIOD_END = new Date("2026-04-01T00:00:00.000Z");

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("Erro: DATABASE_URL não definida. Execute a partir da raiz do projeto (onde está o .env) ou exporte DATABASE_URL.");
    process.exit(1);
  }

  console.log("\n════════════════════════════════════════════════════════════");
  console.log("  Definir todos os usuários no plano BASICO (01/03/2026)");
  console.log("════════════════════════════════════════════════════════════\n");

  const total = await prisma.user.count();
  console.log(`Total de usuários no banco: ${total}\n`);

  if (total === 0) {
    console.log("Nenhum usuário para atualizar.");
    await prisma.$disconnect();
    return;
  }

  const result = await prisma.user.updateMany({
    data: {
      plan: "BASICO",
      planInterval: null,
      currentPeriodEnd: PERIOD_END,
      evolutionCount: 0,
    },
  });

  console.log(`Atualizados: ${result.count} usuário(s).`);
  console.log("\nAlterações aplicadas (somente billing/plano):");
  console.log("  - plan = \"FREE\"");
  console.log("  - planInterval = null");
  console.log("  - currentPeriodEnd = 01/04/2026 (renovação em 1 mês)");
  console.log("  - evolutionCount = 0 (ciclo mensal zerado)");
  console.log("\nNão alterado: role, isBlocked, stripeCustomerId, etc.");
  console.log("Todos continuam podendo evoluir o plano em /dashboard/planos.");
  console.log("\n════════════════════════════════════════════════════════════\n");
}

main()
  .catch((e) => {
    console.error("Erro:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
