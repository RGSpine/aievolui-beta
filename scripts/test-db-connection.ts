/**
 * Script de Diagnóstico de Conexão com Banco de Dados
 * 
 * Executa:
 *   npx tsx scripts/test-db-connection.ts
 * 
 * Este script vai:
 * 1. Mostrar qual DATABASE_URL está sendo usada (ocultando senha)
 * 2. Testar conexão com o Prisma
 * 3. Tentar criar um usuário de teste
 * 4. Listar todos os usuários do banco
 */

import { PrismaClient } from '@prisma/client';

// Função para ocultar senha na URL
function maskDatabaseUrl(url: string | undefined): string {
  if (!url) return 'NÃO DEFINIDA';
  try {
    const parsed = new URL(url);
    parsed.password = '****OCULTO****';
    return parsed.toString();
  } catch {
    return url.replace(/:([^@]+)@/, ':****OCULTO****@');
  }
}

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
  log('cyan', '          DIAGNÓSTICO DE CONEXÃO COM BANCO DE DADOS          ');
  log('cyan', '════════════════════════════════════════════════════════════\n');

  // 1. Mostrar variáveis de ambiente
  log('blue', '📋 VARIÁVEIS DE AMBIENTE:');
  console.log('');
  console.log('  DATABASE_URL:', maskDatabaseUrl(process.env.DATABASE_URL));
  console.log('  DIRECT_URL:  ', maskDatabaseUrl(process.env.DIRECT_URL));
  console.log('');

  // Validar URLs
  const dbUrl = process.env.DATABASE_URL || '';
  const directUrl = process.env.DIRECT_URL || '';

  if (dbUrl.includes(':6543') && dbUrl.includes('pooler')) {
    log('green', '  ✓ DATABASE_URL parece usar pooler corretamente (porta 6543)');
  } else if (dbUrl.includes(':6543')) {
    log('yellow', '  ⚠ DATABASE_URL usa porta 6543 mas host pode estar errado');
  }

  if (directUrl.includes(':5432') && directUrl.includes('pooler')) {
    log('red', '  ✗ ERRO: DIRECT_URL usa porta 5432 mas com host "pooler" - ISSO NÃO FUNCIONA!');
    log('yellow', '    → A porta 5432 precisa do host DIRETO: db.xxxxx.supabase.co');
  } else if (directUrl.includes(':5432')) {
    log('green', '  ✓ DIRECT_URL parece usar conexão direta (porta 5432)');
  }

  if (!dbUrl.includes('pgbouncer=true') && dbUrl.includes(':6543')) {
    log('red', '  ✗ ERRO: DATABASE_URL com pooler PRECISA de ?pgbouncer=true');
  }

  console.log('');

  // 2. Testar conexão
  log('blue', '🔌 TESTANDO CONEXÃO COM PRISMA:');
  console.log('');

  const prisma = new PrismaClient({
    log: ['error'],
  });

  try {
    // Tenta uma query simples
    await prisma.$connect();
    log('green', '  ✓ Conexão estabelecida com sucesso!');
  } catch (error) {
    log('red', '  ✗ FALHA NA CONEXÃO:');
    console.error('   ', error instanceof Error ? error.message : error);
    console.log('');
    log('yellow', '  💡 DICA: Verifique se a DATABASE_URL está correta no .env');
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log('');

  // 3. Listar usuários existentes
  log('blue', '👥 USUÁRIOS NO BANCO:');
  console.log('');

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isBlocked: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (users.length === 0) {
      log('yellow', '  ⚠ Nenhum usuário encontrado no banco (tabela vazia)');
    } else {
      console.log(`  Total: ${users.length} usuário(s)\n`);
      users.forEach((user, index) => {
        console.log(`  ${index + 1}. ${user.email || 'Sem email'}`);
        console.log(`     ID: ${user.id}`);
        console.log(`     Nome: ${user.name || 'Sem nome'}`);
        console.log(`     Role: ${user.role}`);
        console.log(`     Bloqueado: ${user.isBlocked ? 'SIM' : 'NÃO'}`);
        console.log(`     Criado: ${user.createdAt.toISOString()}`);
        console.log('');
      });
    }
  } catch (error) {
    log('red', '  ✗ Erro ao listar usuários:');
    console.error('   ', error instanceof Error ? error.message : error);
  }

  console.log('');

  // 4. Tentar criar usuário de teste
  log('blue', '🧪 TESTE DE CRIAÇÃO DE USUÁRIO:');
  console.log('');

  const testEmail = `teste_diagnostico_${Date.now()}@mail.com`;
  
  try {
    const testUser = await prisma.user.create({
      data: {
        email: testEmail,
        name: 'Usuário de Teste (Diagnóstico)',
        profession: 'Teste',
        councilType: 'TESTE',
        councilNumber: '000000',
      },
    });

    log('green', `  ✓ Usuário de teste criado com sucesso!`);
    console.log(`     ID: ${testUser.id}`);
    console.log(`     Email: ${testUser.email}`);

    // Limpar usuário de teste
    await prisma.user.delete({ where: { id: testUser.id } });
    log('green', '  ✓ Usuário de teste removido (limpeza)');

  } catch (error) {
    log('red', '  ✗ FALHA ao criar usuário de teste:');
    console.error('   ', error instanceof Error ? error.message : error);
    
    if (error instanceof Error) {
      if (error.message.includes('Unique constraint')) {
        log('yellow', '  💡 O email de teste já existe - pode indicar problema de limpeza anterior');
      }
      if (error.message.includes('FATAL') || error.message.includes('connection')) {
        log('yellow', '  💡 Problema de conexão - verifique DATABASE_URL');
      }
    }
  }

  console.log('');

  // 5. Verificar Supabase Auth (se possível)
  log('blue', '🔐 VERIFICANDO SUPABASE AUTH:');
  console.log('');
  
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  if (!supabaseUrl) {
    log('yellow', '  ⚠ SUPABASE_URL não definida');
  } else {
    log('green', `  ✓ SUPABASE_URL: ${supabaseUrl}`);
  }
  
  if (!serviceKey) {
    log('yellow', '  ⚠ SUPABASE_SERVICE_ROLE_KEY não definida (necessária para operações admin)');
  } else {
    log('green', '  ✓ SUPABASE_SERVICE_ROLE_KEY definida');
  }

  console.log('');
  log('cyan', '════════════════════════════════════════════════════════════');
  log('cyan', '                    FIM DO DIAGNÓSTICO                       ');
  log('cyan', '════════════════════════════════════════════════════════════\n');

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error('Erro fatal no diagnóstico:', error);
  process.exit(1);
});
