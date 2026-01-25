/**
 * Script para LIMPAR COMPLETAMENTE todos os usuários
 * 
 * Este script vai:
 * 1. Deletar todos os usuários do Supabase Auth
 * 2. Deletar todos os usuários do Prisma/PostgreSQL
 * 3. Mostrar status final
 * 
 * Executa:
 *   npx tsx scripts/reset-all-users.ts
 */

import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

// Cores para console
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(color: keyof typeof colors, message: string) {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function main() {
  log('cyan', '\n════════════════════════════════════════════════════════════');
  log('cyan', '           RESET COMPLETO DE USUÁRIOS                        ');
  log('cyan', '════════════════════════════════════════════════════════════\n');

  // Verificar variáveis de ambiente
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    log('red', '✗ ERRO: Variáveis de ambiente não configuradas');
    console.log('  SUPABASE_URL:', supabaseUrl ? 'OK' : 'FALTANDO');
    console.log('  SUPABASE_SERVICE_ROLE_KEY:', serviceRoleKey ? 'OK' : 'FALTANDO');
    process.exit(1);
  }

  log('green', '✓ Variáveis de ambiente OK');
  console.log('');

  // Conectar ao Supabase Admin
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Conectar ao Prisma
  const prisma = new PrismaClient();

  try {
    // ========== PARTE 1: Limpar Supabase Auth ==========
    log('blue', '🔐 LIMPANDO SUPABASE AUTH:');
    console.log('');

    // Listar todos os usuários do Supabase Auth
    const { data: authData, error: listError } = await supabase.auth.admin.listUsers();

    if (listError) {
      log('red', `  ✗ Erro ao listar usuários do Auth: ${listError.message}`);
    } else {
      const authUsers = authData?.users || [];
      console.log(`  Encontrados ${authUsers.length} usuário(s) no Supabase Auth`);

      if (authUsers.length > 0) {
        for (const user of authUsers) {
          console.log(`  - Deletando: ${user.email} (${user.id})`);
          const { error: deleteError } = await supabase.auth.admin.deleteUser(user.id);
          if (deleteError) {
            log('yellow', `    ⚠ Erro ao deletar: ${deleteError.message}`);
          } else {
            log('green', `    ✓ Deletado`);
          }
        }
      } else {
        log('yellow', '  ⚠ Nenhum usuário no Supabase Auth');
      }
    }

    console.log('');

    // ========== PARTE 2: Limpar Prisma ==========
    log('blue', '🗄️ LIMPANDO BANCO DE DADOS (PRISMA):');
    console.log('');

    // Deletar em ordem (respeitando foreign keys)
    try {
      // Primeiro deletar evoluções
      const deletedEvolutions = await prisma.evolution.deleteMany({});
      console.log(`  - Evoluções deletadas: ${deletedEvolutions.count}`);

      // Depois deletar pacientes
      const deletedPatients = await prisma.patient.deleteMany({});
      console.log(`  - Pacientes deletados: ${deletedPatients.count}`);

      // Deletar sessões
      const deletedSessions = await prisma.session.deleteMany({});
      console.log(`  - Sessões deletadas: ${deletedSessions.count}`);

      // Deletar accounts
      const deletedAccounts = await prisma.account.deleteMany({});
      console.log(`  - Accounts deletadas: ${deletedAccounts.count}`);

      // Deletar verification tokens
      const deletedTokens = await prisma.verificationToken.deleteMany({});
      console.log(`  - Tokens deletados: ${deletedTokens.count}`);

      // Por fim, deletar usuários
      const deletedUsers = await prisma.user.deleteMany({});
      console.log(`  - Usuários deletados: ${deletedUsers.count}`);

      log('green', '  ✓ Banco de dados limpo com sucesso!');
    } catch (error) {
      log('red', `  ✗ Erro ao limpar banco: ${error instanceof Error ? error.message : error}`);
    }

    console.log('');

    // ========== PARTE 3: Verificação Final ==========
    log('blue', '📊 VERIFICAÇÃO FINAL:');
    console.log('');

    // Verificar Supabase Auth
    const { data: finalAuthData } = await supabase.auth.admin.listUsers();
    const finalAuthCount = finalAuthData?.users?.length || 0;
    console.log(`  Usuários no Supabase Auth: ${finalAuthCount}`);

    // Verificar Prisma
    const finalPrismaCount = await prisma.user.count();
    console.log(`  Usuários no Prisma: ${finalPrismaCount}`);

    if (finalAuthCount === 0 && finalPrismaCount === 0) {
      log('green', '\n  ✓ SISTEMA COMPLETAMENTE LIMPO!');
    } else {
      log('yellow', '\n  ⚠ Ainda existem usuários no sistema');
    }

    console.log('');
    log('cyan', '════════════════════════════════════════════════════════════');
    log('cyan', '                    PRÓXIMOS PASSOS                          ');
    log('cyan', '════════════════════════════════════════════════════════════');
    console.log('');
    console.log('  1. Limpe os cookies do navegador (ou use aba anônima)');
    console.log('  2. Reinicie o servidor Next.js (npm run dev)');
    console.log('  3. Acesse /register e crie um novo usuário');
    console.log('  4. No Supabase SQL Editor, promova para ADMIN:');
    console.log('');
    console.log('     UPDATE "User"');
    console.log('     SET "role" = \'ADMIN\'');
    console.log('     WHERE "email" = \'seu-email@exemplo.com\';');
    console.log('');
    log('cyan', '════════════════════════════════════════════════════════════\n');

  } catch (error) {
    log('red', `\n✗ Erro fatal: ${error instanceof Error ? error.message : error}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(console.error);
