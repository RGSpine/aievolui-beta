import dotenv from "dotenv";
import { resolvePrismaDatabaseUrl } from "../src/lib/prisma-db-url";
import { professionPublicLabel } from "../src/lib/profession-options";

dotenv.config();
if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}

async function main() {
  if (!process.argv.includes("--apply")) {
    console.error("Uso: npx tsx scripts/backfill-showcase-profiles.ts --apply");
    console.error("Republica todos os profissionais já cadastrados. Não rode de novo sem necessidade.");
    process.exit(1);
  }

  const { prisma } = await import("../src/lib/prisma");
  const users = await prisma.user.findMany({
    where: { isBlocked: false },
    select: {
      id: true,
      profession: true,
      avatarUrl: true,
      image: true,
      professionalProfile: {
        select: {
          id: true,
          publicPhotoUrl: true,
          publicHeadline: true,
        },
      },
    },
  });

  let created = 0;
  let updated = 0;
  for (const user of users) {
    const headline = professionPublicLabel(user.profession);
    const photo = user.avatarUrl || user.image || null;
    const existing = user.professionalProfile;
    if (!existing) {
      await prisma.professionalProfile.create({
        data: {
          userId: user.id,
          showcaseApproved: true,
          publicPhotoUrl: photo,
          publicHeadline: headline,
        },
      });
      created += 1;
      continue;
    }
    await prisma.professionalProfile.update({
      where: { id: existing.id },
      data: {
        showcaseApproved: true,
        publicPhotoUrl: existing.publicPhotoUrl ?? photo,
        publicHeadline: existing.publicHeadline ?? headline,
      },
    });
    updated += 1;
  }

  console.log(JSON.stringify({ scanned: users.length, created, updated }));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
