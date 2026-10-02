import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { prisma } from "../src/lib/prisma";
import { runMarketplaceYieldJob } from "../src/lib/marketplace/marketplace-sync";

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
  const summary = await runMarketplaceYieldJob();
  console.log("marketplace-yield", summary);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
