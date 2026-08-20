/**
 * Dry-run do cancelamento Stripe — só lê DB + Stripe, não cancela nem apaga.
 *
 * Uso: npx tsx scripts/diagnose-stripe-cancel-dry-run.ts
 *      npx tsx scripts/diagnose-stripe-cancel-dry-run.ts --email=alguem@email.com
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { PrismaClient } from "@prisma/client";
import Stripe from "stripe";
import { shouldCancelSubscriptionImmediately } from "../src/lib/stripe-billing-cancel";

loadEnvFromProjectRoot();

function argValue(name: string): string | null {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : null;
}

function maskId(id: string | null | undefined): string {
  if (!id) return "(ausente)";
  if (id.length <= 10) return "***";
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

async function main() {
  const emailFilter = argValue("email")?.toLowerCase() ?? null;
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    console.error("STRIPE_SECRET_KEY ausente no .env");
    process.exit(1);
  }

  const mode = secret.startsWith("sk_live_")
    ? "live"
    : secret.startsWith("sk_test_")
      ? "test"
      : "unknown";
  console.log("=== Dry-run cancelamento Stripe (READ-ONLY) ===\n");
  console.log("Stripe mode:", mode);
  console.log("Filtro email:", emailFilter ?? "(amostra de até 8 contas com Stripe)\n");

  const stripe = new Stripe(secret);
  const prisma = new PrismaClient();

  try {
    await stripe.balance.retrieve();
    console.log("Conexão Stripe: OK\n");
  } catch (err) {
    console.error(
      "Conexão Stripe FALHOU:",
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }

  const users = await prisma.user.findMany({
    where: {
      AND: [
        emailFilter ? { email: { equals: emailFilter, mode: "insensitive" } } : {},
        {
          OR: [
            { stripeCustomerId: { not: null } },
            { stripeSubscriptionId: { not: null } },
          ],
        },
      ],
    },
    select: {
      id: true,
      email: true,
      plan: true,
      accountStatus: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      currentPeriodEnd: true,
    },
    take: emailFilter ? 5 : 8,
    orderBy: { createdAt: "desc" },
  });

  if (users.length === 0) {
    console.log("Nenhum utilizador com stripeCustomerId/stripeSubscriptionId encontrado.");
    await prisma.$disconnect();
    return;
  }

  console.log(`Utilizadores a inspecionar: ${users.length}\n`);

  for (const user of users) {
    console.log("─".repeat(60));
    console.log("email:", user.email);
    console.log("plan/status:", user.plan, "/", user.accountStatus);
    console.log("customer:", maskId(user.stripeCustomerId));
    console.log("subscription (db):", maskId(user.stripeSubscriptionId));
    console.log(
      "periodEnd (db):",
      user.currentPeriodEnd ? user.currentPeriodEnd.toISOString() : "(null)",
    );

    const subs: Stripe.Subscription[] = [];

    if (user.stripeSubscriptionId) {
      try {
        subs.push(await stripe.subscriptions.retrieve(user.stripeSubscriptionId));
      } catch (err) {
        console.log(
          "  ⚠ subscription do DB não encontrada na Stripe:",
          err instanceof Error ? err.message : err,
        );
      }
    }

    if (user.stripeCustomerId) {
      try {
        const listed = await stripe.subscriptions.list({
          customer: user.stripeCustomerId,
          status: "all",
          limit: 10,
        });
        for (const s of listed.data) {
          if (!subs.some((x) => x.id === s.id)) subs.push(s);
        }
        await stripe.customers.retrieve(user.stripeCustomerId);
        console.log("  customer Stripe: existe");
      } catch (err) {
        console.log(
          "  ⚠ customer Stripe:",
          err instanceof Error ? err.message : err,
        );
      }
    }

    if (subs.length === 0) {
      console.log("  → Sem assinaturas abertas na Stripe (nada a cancelar).");
      console.log(
        "  Simulação account_delete: apagaria customer (se existir) | subscription_cancel: skip",
      );
      continue;
    }

    for (const sub of subs) {
      const forDelete = shouldCancelSubscriptionImmediately("account_delete", sub.status);
      const forCancelUi = shouldCancelSubscriptionImmediately(
        "subscription_cancel",
        sub.status,
      );
      console.log(`  sub ${maskId(sub.id)} status=${sub.status} cancel_at_period_end=${sub.cancel_at_period_end}`);
      console.log(
        `    SE deletar conta → ${forDelete ? "CANCELAR JÁ + apagar customer" : "(?)"}`,
      );
      console.log(
        `    SE cancelar na UI → ${
          forCancelUi
            ? "CANCELAR JÁ (sem cobrança futura)"
            : "agendar cancel_at_period_end (mantém acesso até o fim do período)"
        }`,
      );
    }
  }

  console.log("\n" + "─".repeat(60));
  console.log("Dry-run concluído. Nenhuma assinatura/customer foi alterada.");
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
