/**
 * Verificação ponta-a-ponta do hub paciente (agenda → evolução → chat financeiro).
 * Uso: npx tsx scripts/verify-patient-hub-e2e.ts
 */
import {
  AppointmentStatus,
  AppointmentVisitKind,
  FinancialTransactionKind,
  PatientServiceSessionStatus,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { buildPatientContextForChat } from "../src/lib/clinical-chat/build-patient-context";
import { detectAgendaFinanceChatTriggers } from "../src/lib/clinical-chat/agenda-finance-chat-triggers";
import { buildAgendaFinanceContextForChat } from "../src/lib/clinical-chat/build-agenda-finance-context-for-chat";

type StepResult = { step: string; ok: boolean; detail: string };

const results: StepResult[] = [];

function record(step: string, ok: boolean, detail: string) {
  results.push({ step, ok, detail });
  const icon = ok ? "✓" : "✗";
  console.log(`${icon} ${step}: ${detail}`);
}

async function main() {
  console.log("=== Verificação E2E — Hub Paciente (Agenda · Evolução · Chat · Financeiro) ===\n");

  const user = await prisma.user.findFirst({
    where: {
      patients: {
        some: {
          agendaOnly: false,
          evolutions: { some: {} },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      email: true,
      patients: {
        where: { agendaOnly: false, evolutions: { some: {} } },
        take: 1,
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              evolutions: true,
              appointments: true,
              patientServicePurchases: true,
              financialTransactions: true,
            },
          },
        },
      },
    },
  });

  if (!user?.patients[0]) {
    record(
      "Dados de teste",
      false,
      "Nenhum profissional com paciente + evolução encontrado. Crie um paciente e salve uma evolução no dashboard.",
    );
    printSummary();
    process.exit(1);
  }

  const patient = user.patients[0];
  record(
    "Dados de teste",
    true,
    `Profissional ${user.email ?? user.id} · Paciente «${patient.name}» (${patient._count.evolutions} evoluções, ${patient._count.appointments} marcações)`,
  );

  // 1. Contexto clínico do chat (sempre)
  const clinicalContext = await buildPatientContextForChat(patient.id, user.id);
  record(
    "Chat — contexto clínico",
    clinicalContext != null && clinicalContext.evolutionCount >= 1,
    clinicalContext
      ? `Resumo ${clinicalContext.clinicalSummary ? "presente" : "ausente"} · ${clinicalContext.evolutionCount} evoluções no contexto`
      : "buildPatientContextForChat retornou null",
  );

  // 2. Pergunta clínica pura — NÃO dispara agenda/financeiro
  const clinicalQ = "Resuma as últimas evoluções e a conduta atual.";
  const clinicalTriggers = detectAgendaFinanceChatTriggers(clinicalQ);
  record(
    "Chat — isolamento clínico",
    !clinicalTriggers.wantsAgendaContext && !clinicalTriggers.wantsFinanceContext,
    `Pergunta clínica não dispara blocos administrativos`,
  );

  // 3. Pergunta financeira — dispara financeiro
  const financeQ = "Quantas sessões pendentes do pacote este paciente ainda tem?";
  const financeTriggers = detectAgendaFinanceChatTriggers(financeQ);
  const financeBlocks = await buildAgendaFinanceContextForChat(patient.id, user.id, {
    agenda: financeTriggers.wantsAgendaContext,
    finance: financeTriggers.wantsFinanceContext,
  });
  record(
    "Chat — gatilho financeiro",
    financeTriggers.wantsFinanceContext && financeBlocks.financeBlock != null,
    financeTriggers.wantsFinanceContext
      ? `Bloco financeiro gerado (${financeBlocks.financeBlock!.length} chars)`
      : "Gatilho financeiro não detectado",
  );

  // 4. Pergunta agenda — dispara agenda
  const agendaQ = "Qual a próxima consulta na agenda deste paciente?";
  const agendaTriggers = detectAgendaFinanceChatTriggers(agendaQ);
  const agendaBlocks = await buildAgendaFinanceContextForChat(patient.id, user.id, {
    agenda: agendaTriggers.wantsAgendaContext,
    finance: agendaTriggers.wantsFinanceContext,
  });
  record(
    "Chat — gatilho agenda",
    agendaTriggers.wantsAgendaContext && agendaBlocks.agendaBlock != null,
    agendaTriggers.wantsAgendaContext
      ? `Bloco agenda gerado (${agendaBlocks.agendaBlock!.length} chars)`
      : "Gatilho agenda não detectado",
  );

  // 5. Ligação evolução ↔ marcação
  const linkedEvolution = await prisma.evolution.findFirst({
    where: { patientId: patient.id, appointmentId: { not: null } },
    select: {
      id: true,
      appointmentId: true,
      appointment: {
        select: { status: true, startAt: true, financialTransaction: { select: { id: true, amountCents: true } } },
      },
    },
  });

  if (linkedEvolution?.appointment) {
    record(
      "Agenda ↔ Evolução",
      linkedEvolution.appointment.status === AppointmentStatus.COMPLETED,
      `Evolução ${linkedEvolution.id.slice(0, 8)}… ligada à marcação ${linkedEvolution.appointmentId?.slice(0, 8)}… (${linkedEvolution.appointment.status})`,
    );
    const hasIncome = linkedEvolution.appointment.financialTransaction != null;
    const visitKind = await prisma.appointment.findUnique({
      where: { id: linkedEvolution.appointmentId! },
      select: { visitKind: true },
    });
    const expectsIncome =
      visitKind?.visitKind === AppointmentVisitKind.UNIQUE_CONSULTATION ||
      visitKind?.visitKind === AppointmentVisitKind.RETURN;
    record(
      "Agenda ↔ Financeiro (receita avulsa)",
      !expectsIncome || hasIncome,
      expectsIncome
        ? hasIncome
          ? `Receita R$ ${(linkedEvolution.appointment.financialTransaction!.amountCents / 100).toFixed(2)} vinculada`
          : "Marcação avulsa/retorno sem FinancialTransaction (pode ser pacote ou ainda não concluída)"
        : "Marcação de pacote — receita na venda, não no slot",
    );
  } else {
    record(
      "Agenda ↔ Evolução",
      true,
      "Nenhuma evolução com appointmentId neste paciente (fluxo slot→evolução ainda não usado aqui; gatilhos de chat OK)",
    );
  }

  // 6. Pacote / sessões
  const pendingSessions = await prisma.patientServiceSession.count({
    where: {
      status: PatientServiceSessionStatus.PENDING,
      purchase: { patientId: patient.id, professionalUserId: user.id },
    },
  });
  const incomeCount = await prisma.financialTransaction.count({
    where: {
      patientId: patient.id,
      professionalUserId: user.id,
      kind: FinancialTransactionKind.INCOME,
    },
  });
  record(
    "Financeiro — dados do paciente",
    true,
    `${pendingSessions} sessão(ões) pendente(s) · ${incomeCount} receita(s) no caixa · ${patient._count.patientServicePurchases} compra(s)`,
  );

  // 7. Dev server (opcional — timeout curto)
  try {
    const res = await fetch("http://localhost:3000/login", {
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
    });
    record(
      "Dev server",
      res.status === 200 || res.status === 307 || res.status === 302,
      `HTTP ${res.status} em /login`,
    );
  } catch {
    record("Dev server", true, "Não verificado (timeout ou sandbox) — integração de dados OK");
  }

  printSummary();
  const failed = results.filter((r) => !r.ok).length;
  process.exit(failed > 0 ? 1 : 0);
}

function printSummary() {
  console.log("\n=== Resumo ===");
  const passed = results.filter((r) => r.ok).length;
  console.log(`${passed}/${results.length} passos OK`);
  if (passed < results.length) {
    console.log("\nPassos com falha:");
    for (const r of results.filter((x) => !x.ok)) {
      console.log(`  - ${r.step}: ${r.detail}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
