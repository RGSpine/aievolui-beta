/**
 * QA — Concorrência do limite de Intra Users (Consultório = 3 / Clínica = 6).
 *
 * Reproduz EXATAMENTE a lógica transacional de `createIntraUser`
 * (Serializable + count+create + retry P2034) e dispara N criações
 * concorrentes contra um tenant temporário real, garantindo que o teto
 * do plano nunca é ultrapassado sob corrida.
 *
 * Uso: npx tsx scripts/test-intra-user-limit-concurrency.ts
 */
import { PrismaClient, type IntraUserRole } from "@prisma/client";
import dotenv from "dotenv";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { maxIntraUsersForPlan } from "../src/lib/intra-user/constants";
import { normalizePlanTier } from "../src/lib/plan-tier";

dotenv.config();

/**
 * Concorrência real exige múltiplas conexões. A DATABASE_URL (pooler,
 * connection_limit=1) serializaria tudo e geraria timeouts artificiais (P2028),
 * então o teste usa a conexão direta com pool ampliado.
 */
function buildTestConnectionUrl(): string {
  const raw =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  const normalized = resolvePrismaDirectUrl(raw) || resolvePrismaDatabaseUrl(raw);
  try {
    const url = new URL(normalized);
    url.searchParams.set("connection_limit", "15");
    url.searchParams.set("pool_timeout", "30");
    return url.toString();
  } catch {
    return normalized;
  }
}

const prisma = new PrismaClient({
  log: ["error"],
  datasources: { db: { url: buildTestConnectionUrl() } },
});

/** Mesma lógica de createIntraUser (Serializable + retry P2034). */
async function attemptCreateIntraUser(
  tenantId: string,
  max: number,
  name: string,
): Promise<"created" | "limit" | "error"> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const created = await prisma.$transaction(
        async (tx) => {
          const count = await tx.intraUser.count({ where: { userId: tenantId } });
          if (count >= max) return null;
          return tx.intraUser.create({
            data: {
              userId: tenantId,
              name,
              color: "#2563EB",
              role: "MEMBER" as IntraUserRole,
              isOwner: false,
            },
            select: { id: true },
          });
        },
        { isolationLevel: "Serializable", maxWait: 5_000, timeout: 10_000 },
      );
      return created ? "created" : "limit";
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : null;
      if ((code === "P2034" || code === "P2028") && attempt < maxAttempts) {
        continue;
      }
      console.error("  ! erro inesperado na transação:", error);
      return "error";
    }
  }
  return "error";
}

async function runScenario(
  plan: "CONSULTORIO" | "CLINICA",
  concurrency: number,
): Promise<boolean> {
  const max = maxIntraUsersForPlan(normalizePlanTier(plan));
  const email = `qa_intra_limit_${plan}_${Date.now()}@test.local`;

  console.log(`\n── Cenário ${plan} (max=${max}) — ${concurrency} criações concorrentes`);

  const tenant = await prisma.user.create({
    data: { email, name: `QA ${plan}`, plan },
    select: { id: true },
  });

  // Semeia o titular (ADMIN/owner) — conta para o teto.
  await prisma.intraUser.create({
    data: {
      userId: tenant.id,
      name: "Titular",
      color: "#2563EB",
      role: "ADMIN",
      isOwner: true,
    },
  });

  const slotsLivres = max - 1; // já existe o titular
  try {
    const results = await Promise.all(
      Array.from({ length: concurrency }, (_, i) =>
        attemptCreateIntraUser(tenant.id, max, `Concorrente ${i + 1}`),
      ),
    );

    const created = results.filter((r) => r === "created").length;
    const limited = results.filter((r) => r === "limit").length;
    const errored = results.filter((r) => r === "error").length;
    const finalCount = await prisma.intraUser.count({
      where: { userId: tenant.id },
    });

    console.log(`   criados=${created} bloqueados=${limited} erros(retentável)=${errored}`);
    console.log(`   total final no banco=${finalCount} (teto=${max})`);

    // CONTRATO DE SEGURANÇA (invariante crítico): o teto do plano NUNCA pode
    // ser ultrapassado, independentemente do nível de concorrência.
    const semEstouro = finalCount <= max && created <= slotsLivres;

    // DISPONIBILIDADE: sob concorrência realista (poucos pedidos), as 3
    // retentativas bastam e nenhum pedido válido deve falhar de forma retentável.
    const concorrenciaRealista = concurrency <= slotsLivres + 1;
    const disponibilidadeOk = !concorrenciaRealista || errored === 0;

    const ok = semEstouro && disponibilidadeOk;

    if (!semEstouro) {
      console.log(`   ❌ FALHOU — INVARIANTE DE SEGURANÇA VIOLADA (teto ultrapassado).`);
    } else if (!disponibilidadeOk) {
      console.log(`   ❌ FALHOU — pedido válido falhou sob concorrência realista.`);
    } else if (errored > 0) {
      console.log(
        `   ✅ PASSOU — teto respeitado (fail-closed). ${errored} excedente(s) receberam erro retentável "Tente novamente" sob stress extremo, sem estouro.`,
      );
    } else {
      console.log(
        `   ✅ PASSOU — teto respeitado; ${created} criados nas ${slotsLivres} vagas, excedentes bloqueados de forma limpa.`,
      );
    }
    return ok;
  } finally {
    // Cascade remove IntraUsers do tenant.
    await prisma.user.delete({ where: { id: tenant.id } });
  }
}

async function main() {
  console.log("QA — Concorrência do limite de Intra Users");
  let allOk = true;
  try {
    // Concorrência realista (duplo-clique / dois admins simultâneos).
    allOk = (await runScenario("CONSULTORIO", 3)) && allOk;
    allOk = (await runScenario("CLINICA", 3)) && allOk;
    // Stress extremo (dezenas de pedidos simultâneos) — valida o invariante do teto.
    allOk = (await runScenario("CONSULTORIO", 10)) && allOk;
    allOk = (await runScenario("CLINICA", 12)) && allOk;
  } finally {
    await prisma.$disconnect();
  }
  console.log(
    allOk
      ? "\n=== RESULTADO: TODOS OS CENÁRIOS PASSARAM ==="
      : "\n=== RESULTADO: HÁ FALHAS ===",
  );
  process.exit(allOk ? 0 : 1);
}

main().catch((error) => {
  console.error("Erro fatal no teste:", error);
  process.exit(1);
});
