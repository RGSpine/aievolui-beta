import dotenv from "dotenv";
import { resolvePrismaDatabaseUrl } from "../src/lib/prisma-db-url";

dotenv.config();
if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { refreshShowcaseAgendaOpenings } = await import(
    "../src/lib/marketplace/showcase-agenda"
  );

  const users = await prisma.user.findMany({
    where: {
      isBlocked: false,
      professionalProfile: { is: { showcaseApproved: true } },
    },
    select: { id: true },
  });

  let openings = 0;
  for (const user of users) {
    openings += await refreshShowcaseAgendaOpenings(user.id);
  }
  console.log(JSON.stringify({ professionals: users.length, openings }));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
