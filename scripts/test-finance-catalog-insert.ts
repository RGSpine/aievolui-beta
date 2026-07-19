/**
 * QA — Inserção controlada de Serviços e Preços no Catálogo.
 *
 * Reproduz a lógica de `upsertProfessionalService` + `listProfessionalServices`
 * (normalize → sanitize → create/update → listagem ordenada) contra um tenant
 * temporário real, sem autenticação de sessão.
 *
 * Uso: npx tsx scripts/test-finance-catalog-insert.ts
 */
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import { z } from "zod";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import { normalizeCatalogServiceFields } from "../src/lib/finance/catalog-service-name";
import { sanitizeText } from "../src/lib/sanitize";
import { rawMoneyToCents } from "../src/components/dashboard/finances/finance-format";

dotenv.config();

function buildTestConnectionUrl(): string {
  const raw =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  const normalized = resolvePrismaDirectUrl(raw) || resolvePrismaDatabaseUrl(raw);
  try {
    const url = new URL(normalized);
    url.searchParams.set("connection_limit", "5");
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

const upsertServiceSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
  defaultPriceCents: z.coerce.number().int().min(0).max(100_000_000),
  active: z.boolean().optional(),
});

type CatalogRow = {
  id: string;
  name: string;
  description: string | null;
  defaultPriceCents: number;
  active: boolean;
};

/** Espelha upsertProfessionalService (sem auth / revalidate). */
async function upsertProfessionalServiceForUser(
  userId: string,
  input: unknown,
): Promise<{ success: true; data: { id: string } } | { success: false; error: string }> {
  const parsed = upsertServiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join(" "),
    };
  }
  const { id, name, description, defaultPriceCents, active } = parsed.data;
  const normalized = normalizeCatalogServiceFields(name, description ?? null);

  if (id) {
    const existing = await prisma.professionalService.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return { success: false, error: "Serviço não encontrado." };
    }
    await prisma.professionalService.update({
      where: { id },
      data: {
        name: normalized.name,
        description: normalized.description ? sanitizeText(normalized.description) : null,
        defaultPriceCents,
        ...(active !== undefined ? { active } : {}),
      },
    });
    return { success: true, data: { id } };
  }

  const row = await prisma.professionalService.create({
    data: {
      userId,
      name: sanitizeText(normalized.name),
      description: normalized.description ? sanitizeText(normalized.description) : null,
      defaultPriceCents,
      active: active ?? true,
    },
    select: { id: true },
  });
  return { success: true, data: { id: row.id } };
}

/** Espelha listProfessionalServices. */
async function listProfessionalServicesForUser(userId: string): Promise<CatalogRow[]> {
  return prisma.professionalService.findMany({
    where: { userId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      defaultPriceCents: true,
      active: true,
    },
  });
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main() {
  console.log("QA — Inserção controlada de Serviços e Preços no Catálogo\n");

  const email = `qa_finance_catalog_${Date.now()}@test.local`;
  const tenant = await prisma.user.create({
    data: { email, name: "QA Catálogo Financeiro", plan: "CONSULTORIO" },
    select: { id: true },
  });

  let passed = 0;
  let failed = 0;

  const check = (label: string, ok: boolean, detail?: string) => {
    if (ok) {
      passed += 1;
      console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ""}`);
    } else {
      failed += 1;
      console.log(`  ❌ ${label}${detail ? ` — ${detail}` : ""}`);
    }
  };

  try {
    // ── 1. Conversão de preço UI → centavos (mesma regra do formulário) ──
    console.log("── 1. Conversão de valores (rawMoneyToCents)");
    check(' "250,00" → 25000', rawMoneyToCents("250,00") === 25000);
    check(' "1.200,50" → 120050', rawMoneyToCents("1.200,50") === 120050);
    check(' "80" → 8000', rawMoneyToCents("80") === 8000);
    check(" preço inválido → null", rawMoneyToCents("abc") === null);

    // ── 2. Inserção de 3 serviços com preços distintos ──
    console.log("\n── 2. Inserção no catálogo");
    const fixtures = [
      {
        name: "Consulta inicial",
        description: "Avaliação clínica completa",
        priceRaw: "250,00",
        expectedCents: 25000,
      },
      {
        name: "Sessão de retorno",
        description: null as string | null,
        priceRaw: "180,00",
        expectedCents: 18000,
      },
      {
        name: "Pacote 10 sessões",
        description: "Pacote mensal",
        priceRaw: "1.500,00",
        expectedCents: 150000,
      },
    ];

    const createdIds: string[] = [];
    for (const fx of fixtures) {
      const cents = rawMoneyToCents(fx.priceRaw);
      assert(cents === fx.expectedCents, `cents mismatch for ${fx.name}`);
      const res = await upsertProfessionalServiceForUser(tenant.id, {
        name: fx.name,
        description: fx.description ?? undefined,
        defaultPriceCents: cents,
      });
      check(
        `criar "${fx.name}" (${fx.priceRaw})`,
        res.success === true,
        res.success ? `id=${res.data.id}` : res.error,
      );
      if (res.success) createdIds.push(res.data.id);
    }

    // ── 3. Listagem — catálogo deve registrar todos ──
    console.log("\n── 3. Listagem do catálogo");
    const listed = await listProfessionalServicesForUser(tenant.id);
    check("catálogo tem 3 serviços", listed.length === 3, `found=${listed.length}`);

    for (const fx of fixtures) {
      const row = listed.find((r) => r.name === fx.name);
      check(
        `registrado: "${fx.name}"`,
        Boolean(row) &&
          row!.defaultPriceCents === fx.expectedCents &&
          row!.active === true &&
          (fx.description == null
            ? row!.description == null
            : row!.description === fx.description),
        row
          ? `price=${row.defaultPriceCents} active=${row.active}`
          : "não encontrado",
      );
    }

    // Ordenação: active desc, name asc
    const names = listed.map((r) => r.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "pt-BR"));
    check(
      "ordenação por nome (ativos)",
      names.join("|") === sorted.join("|"),
      names.join(", "),
    );

    // ── 4. Update de preço/nome (fluxo "Editar" do Catálogo) ──
    console.log("\n── 4. Atualização de serviço existente");
    const targetId = createdIds[0]!;
    const newCents = rawMoneyToCents("275,50");
    assert(newCents === 27550, "update cents");
    const upd = await upsertProfessionalServiceForUser(tenant.id, {
      id: targetId,
      name: "Consulta inicial (revisada)",
      description: "Avaliação clínica completa — atualizada",
      defaultPriceCents: newCents,
    });
    check("update sucesso", upd.success === true);

    const afterUpdate = await listProfessionalServicesForUser(tenant.id);
    const updated = afterUpdate.find((r) => r.id === targetId);
    check(
      "preço/nome atualizados no catálogo",
      Boolean(updated) &&
        updated!.name === "Consulta inicial (revisada)" &&
        updated!.defaultPriceCents === 27550,
      updated
        ? `"${updated.name}" @ ${updated.defaultPriceCents}`
        : "não encontrado",
    );
    check("ainda 3 serviços após update", afterUpdate.length === 3);

    // ── 5. Isolamento de tenant ──
    console.log("\n── 5. Isolamento entre tenants");
    const other = await prisma.user.create({
      data: {
        email: `qa_finance_catalog_other_${Date.now()}@test.local`,
        name: "QA Outro Tenant",
        plan: "CONSULTORIO",
      },
      select: { id: true },
    });
    try {
      const otherList = await listProfessionalServicesForUser(other.id);
      check("outro tenant vê catálogo vazio", otherList.length === 0);

      const leakAttempt = await upsertProfessionalServiceForUser(other.id, {
        id: targetId,
        name: "Tentativa de overwrite",
        defaultPriceCents: 1,
      });
      check(
        "update cross-tenant bloqueado",
        leakAttempt.success === false && leakAttempt.error === "Serviço não encontrado.",
      );

      const stillOurs = await listProfessionalServicesForUser(tenant.id);
      const intact = stillOurs.find((r) => r.id === targetId);
      check(
        "serviço original intacto",
        Boolean(intact) && intact!.name === "Consulta inicial (revisada)",
      );
    } finally {
      await prisma.user.delete({ where: { id: other.id } });
    }

    // ── 6. Rejeição de input inválido ──
    console.log("\n── 6. Validação de entrada");
    const badName = await upsertProfessionalServiceForUser(tenant.id, {
      name: "",
      defaultPriceCents: 1000,
    });
    check("nome vazio rejeitado", badName.success === false);

    const badPrice = await upsertProfessionalServiceForUser(tenant.id, {
      name: "Serviço inválido",
      defaultPriceCents: -10,
    });
    check("preço negativo rejeitado", badPrice.success === false);
  } catch (error) {
    failed += 1;
    console.error("\n  ❌ Erro inesperado:", error);
  } finally {
    await prisma.user.delete({ where: { id: tenant.id } }).catch(() => undefined);
    await prisma.$disconnect();
  }

  console.log(
    failed === 0
      ? `\n=== RESULTADO: PASSOU (${passed} checks) ===`
      : `\n=== RESULTADO: FALHOU (${failed} falhas / ${passed} ok) ===`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
