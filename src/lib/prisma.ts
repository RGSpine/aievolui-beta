import { PrismaClient } from '@prisma/client'

// Singleton pattern para prevenir múltiplas instâncias do PrismaClient
// Compatível com Next.js 16 e Turbopack
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Verifica se as URLs de conexão estão configuradas corretamente
const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;

if (databaseUrl) {
  // Para usar o Transaction Pooler (porta 6543), o Prisma PRECISA do parâmetro pgbouncer=true
  if (databaseUrl.includes(':6543') && !databaseUrl.includes('pgbouncer=true')) {
    console.warn(
      '⚠️ ATENÇÃO: DATABASE_URL está usando o Transaction Pooler (porta 6543) sem o parâmetro pgbouncer=true.\n' +
      'Adicione ?pgbouncer=true no final da URL para o Prisma funcionar corretamente.'
    );
  }
}

if (!directUrl && process.env.NODE_ENV === 'development') {
  console.warn(
    '⚠️ ATENÇÃO: DIRECT_URL não está configurada.\n' +
    'O Prisma CLI (migrate, db push) precisa de uma conexão direta (porta 5432) para funcionar corretamente.'
  );
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
