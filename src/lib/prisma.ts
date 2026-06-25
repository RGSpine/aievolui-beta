import { PrismaClient } from "@prisma/client";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "@/lib/prisma-db-url";

// Singleton pattern para prevenir múltiplas instâncias do PrismaClient
// Compatível com Next.js 16 e Turbopack
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;

if (databaseUrl) {
  if (databaseUrl.includes(":6543") && !databaseUrl.includes("pgbouncer=true")) {
    console.warn(
      "⚠️ ATENÇÃO: DATABASE_URL usa Transaction Pooler (6543) sem pgbouncer=true — será aplicado automaticamente pelo Prisma client.",
    );
  }
  if (!databaseUrl.includes("connection_limit=")) {
    console.info(
      "[prisma] connection_limit=1 aplicado automaticamente (recomendado para Supabase + Next.js).",
    );
  }
  if (!databaseUrl.includes("sslmode=")) {
    console.info("[prisma] sslmode=require será aplicado automaticamente na DATABASE_URL.");
  }
}

if (!directUrl && process.env.NODE_ENV === "development") {
  console.warn(
    "⚠️ ATENÇÃO: DIRECT_URL não está configurada.\n" +
      "O Prisma CLI (migrate, db push) precisa de DIRECT_URL (Session pooler :5432 ou db.[ref].supabase.co).\n" +
      "Rode: npm run db:patch-env",
  );
}

const prismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(databaseUrl
      ? { datasources: { db: { url: resolvePrismaDatabaseUrl(databaseUrl) } } }
      : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prismaClient;
}

export const prisma = prismaClient;

export { resolvePrismaDatabaseUrl, resolvePrismaDirectUrl } from "@/lib/prisma-db-url";
