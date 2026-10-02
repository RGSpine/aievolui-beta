import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { prisma } from "../src/lib/prisma";
import { ADMIN_EMAIL } from "../src/lib/plan-limits";
import { enableDefaultYieldForUser } from "../src/lib/marketplace/marketplace-sync";

dotenv.config();

if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}
if (process.env.DIRECT_URL?.trim()) {
  process.env.DIRECT_URL = resolvePrismaDirectUrl(process.env.DIRECT_URL);
} else if (process.env.DATABASE_URL?.trim()) {
  process.env.DIRECT_URL = resolvePrismaDirectUrl(process.env.DATABASE_URL);
}

async function main() {
  const owner = await prisma.user.findFirst({
    where: { email: { equals: ADMIN_EMAIL, mode: "insensitive" } },
    select: { id: true, email: true, officeAddress: true },
  });
  if (!owner) {
    console.error(`Dono ${ADMIN_EMAIL} não encontrado.`);
    process.exit(1);
  }
  const summary = await enableDefaultYieldForUser(owner.id);
  console.log("yield dono", { email: owner.email, officeAddress: owner.officeAddress, ...summary });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
