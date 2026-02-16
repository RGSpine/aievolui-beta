/**
 * Script de limpeza de evoluções duplicadas
 * 
 * Regras:
 * - NUNCA apaga pacientes
 * - NUNCA apaga evoluções com PDF
 * - Apenas apaga evoluções SEM PDF quando existe outra evolução COM PDF
 *   para o mesmo paciente na mesma data
 * 
 * Uso: npx tsx scripts/cleanup-duplicate-evolutions.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DIRECT_URL || process.env.DATABASE_URL,
    },
  },
});

async function main() {
  console.log("========================================");
  console.log("  LIMPEZA DE EVOLUÇÕES DUPLICADAS");
  console.log("========================================\n");

  // 1. Buscar TODAS as evoluções (todos os usuários, todos os pacientes)
  const allEvolutions = await prisma.evolution.findMany({
    select: {
      id: true,
      patientId: true,
      date: true,
      pdfUrl: true,
      createdAt: true,
      patient: {
        select: {
          name: true,
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      },
    },
    orderBy: { date: "asc" },
  });

  console.log(`📊 Total de evoluções no banco: ${allEvolutions.length}\n`);

  // 2. Agrupar por paciente + data (mesmo dia)
  const grouped: Record<string, typeof allEvolutions> = {};

  for (const evo of allEvolutions) {
    const dateKey = new Date(evo.date).toISOString().split("T")[0]; // YYYY-MM-DD
    const key = `${evo.patientId}__${dateKey}`;

    if (!grouped[key]) {
      grouped[key] = [];
    }
    grouped[key].push(evo);
  }

  // 3. Identificar duplicatas
  const toDelete: string[] = [];
  const report: {
    patientName: string;
    userName: string;
    date: string;
    evolutionId: string;
    hasPdf: boolean;
    createdAt: Date;
  }[] = [];

  for (const [_key, evolutions] of Object.entries(grouped)) {
    if (evolutions.length <= 1) continue; // Sem duplicatas neste grupo

    const withPdf = evolutions.filter(
      (e) => e.pdfUrl && e.pdfUrl.trim() !== ""
    );
    const withoutPdf = evolutions.filter(
      (e) => !e.pdfUrl || e.pdfUrl.trim() === ""
    );

    // Só deletar se existe pelo menos uma COM PDF e outras SEM PDF
    if (withPdf.length > 0 && withoutPdf.length > 0) {
      for (const evo of withoutPdf) {
        toDelete.push(evo.id);
        report.push({
          patientName: evo.patient.name,
          userName: evo.patient.user?.name || evo.patient.user?.email || "Desconhecido",
          date: new Date(evo.date).toISOString().split("T")[0],
          evolutionId: evo.id,
          hasPdf: false,
          createdAt: evo.createdAt,
        });
      }
    }
  }

  // 4. Relatório detalhado
  console.log("─────────────────────────────────────────");
  console.log("  DIAGNÓSTICO - DUPLICATAS ENCONTRADAS");
  console.log("─────────────────────────────────────────\n");

  if (report.length === 0) {
    console.log("✅ Nenhuma duplicata encontrada. Banco de dados limpo!\n");
    await prisma.$disconnect();
    return;
  }

  // Agrupar por usuário para o relatório
  const byUser: Record<string, typeof report> = {};
  for (const r of report) {
    if (!byUser[r.userName]) byUser[r.userName] = [];
    byUser[r.userName].push(r);
  }

  for (const [userName, entries] of Object.entries(byUser)) {
    console.log(`👤 Usuário: ${userName}`);
    for (const entry of entries) {
      console.log(
        `   ❌ Paciente: ${entry.patientName} | Data: ${entry.date} | ID: ${entry.evolutionId} | Criada em: ${entry.createdAt.toISOString()}`
      );
    }
    console.log("");
  }

  console.log(`📋 Total de duplicatas a remover: ${toDelete.length}`);
  console.log(`🛡️  Evoluções com PDF: PROTEGIDAS (não serão tocadas)`);
  console.log(`🛡️  Pacientes: PROTEGIDOS (nenhum será removido)\n`);

  // 5. Executar a limpeza
  console.log("─────────────────────────────────────────");
  console.log("  EXECUTANDO LIMPEZA...");
  console.log("─────────────────────────────────────────\n");

  const deleteResult = await prisma.evolution.deleteMany({
    where: {
      id: { in: toDelete },
    },
  });

  console.log(`✅ ${deleteResult.count} evolução(ões) duplicada(s) removida(s) com sucesso.\n`);

  // 6. Verificação pós-limpeza
  const remainingEvolutions = await prisma.evolution.count();
  const remainingPatients = await prisma.patient.count();
  const remainingWithPdf = await prisma.evolution.count({
    where: {
      pdfUrl: { not: null },
    },
  });

  console.log("─────────────────────────────────────────");
  console.log("  VERIFICAÇÃO PÓS-LIMPEZA");
  console.log("─────────────────────────────────────────\n");
  console.log(`📊 Evoluções restantes: ${remainingEvolutions}`);
  console.log(`📊 Evoluções com PDF: ${remainingWithPdf}`);
  console.log(`📊 Pacientes (intactos): ${remainingPatients}`);
  console.log(`\n✅ Limpeza concluída com segurança!\n`);

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error("❌ Erro durante a limpeza:", error);
  prisma.$disconnect();
  process.exit(1);
});
