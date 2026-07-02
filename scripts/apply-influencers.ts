/**
 * Marca parceiros como Influencer: PRO com todos os limites, sem Stripe.
 * E-mails fixos do programa LEAN (ajuste a lista abaixo se precisar).
 *
 *   npx tsx scripts/apply-influencers.ts
 *   ou: npm run apply-influencers
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const INFLUENCER_EMAILS = [
  "contato.brendatrofino@gmail.com",
  "wagnitz@live.com",
  "madupontim@hotmail.com",
] as const;

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("Defina DATABASE_URL (.env na raiz do projeto).");
    process.exit(1);
  }

  console.log("\n══ Aplicar Influencers (PRO sem Stripe) ══\n");

  for (const raw of INFLUENCER_EMAILS) {
    const email = raw.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      console.warn(`⚠ Não encontrado: ${raw}`);
      continue;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isInfluencer: true,
        plan: "PREMIUM",
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        stripePriceId: null,
        currentPeriodEnd: null,
        planInterval: null,
      },
    });

    console.log(`✓ ${user.name || user.email} <${user.email}> → PRO + Influencer`);
  }

  console.log("\nConcluído.\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
