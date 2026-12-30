/**
 * Snapshot de métricas para o briefing de captação (PO / Capital Ventures).
 *
 * Espelha a lógica de `src/app/actions/crm.ts#getCrmOverview`:
 *  - MRR estimado = soma de `monthlyRevenueCentsForPlan(plan, planInterval)`
 *  - influencer fora do MRR
 *  - Básico sem Stripe não gera receita direta
 *
 * Read-only. Não escreve nada no banco.
 * Uso: node --env-file=.env scripts/po-metrics-snapshot.mjs
 */
import pg from "pg";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL/DIRECT_URL ausente.");
  process.exit(1);
}

const MONTHLY_CENTS = {
  BASICO: 1890,
  PROFISSIONAL: 4990,
  PREMIUM: 8790,
  CONSULTORIO: 15980,
  CLINICA: 27370,
};
const LEGACY = {
  FREE: "BASICO",
  STARTER: "PROFISSIONAL",
  PRO: "PREMIUM",
  STARTER_CLINICA: "CONSULTORIO",
  PRO_CLINICA: "CLINICA",
};

function mrrCents(plan, interval) {
  if (!plan) return 0;
  const upper = String(plan).trim().toUpperCase();
  if (["", "PENDING", "INCOMPLETE", "NONE", "NULL"].includes(upper)) return 0;
  const tier = LEGACY[upper] ?? upper;
  const monthly = MONTHLY_CENTS[tier];
  if (!monthly) return 0;
  return interval === "ANNUAL" ? Math.round(monthly * 0.8) : monthly;
}

const brl = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const parsed = new URL(url);
parsed.searchParams.delete("sslmode");
const pool = new pg.Pool({
  connectionString: parsed.toString(),
  ssl: { rejectUnauthorized: false },
});

try {
  const users = await pool.query(`
    SELECT plan, plan_interval, is_influencer, account_status, stripe_subscription_id,
           stripe_cancel_at_period_end, "createdAt"
    FROM "User"
  `);

  const paidUsers = await pool.query(`
    SELECT id, name, email, plan, plan_interval, current_period_end,
           stripe_cancel_at_period_end, stripe_subscription_id, "createdAt"
    FROM "User"
    WHERE is_influencer = false
      AND (stripe_subscription_id IS NOT NULL
           OR plan IN ('PROFISSIONAL','PREMIUM','CONSULTORIO','CLINICA','STARTER','PRO','STARTER_CLINICA','PRO_CLINICA'))
    ORDER BY "createdAt" ASC
  `);

  const byPlan = {};
  let mrrTotal = 0;
  let paidCustomers = 0;
  let influencers = 0;
  let activeAccounts = 0;
  for (const u of users.rows) {
    if (u.is_influencer) {
      influencers += 1;
      continue;
    }
    if (u.account_status === "ACTIVE") activeAccounts += 1;
    const cents = mrrCents(u.plan, u.plan_interval);
    if (cents > 0) {
      paidCustomers += 1;
      mrrTotal += cents;
    }
    const key = `${u.plan ?? "NULL"}/${u.plan_interval ?? "—"}`;
    byPlan[key] = (byPlan[key] ?? 0) + 1;
  }

  const patients = await pool.query(`SELECT count(*)::int AS n FROM "Patient"`).catch(() => ({
    rows: [{ n: null }],
  }));
  const evolutions = await pool.query(`SELECT count(*)::int AS n FROM "Evolution"`).catch(() => ({
    rows: [{ n: null }],
  }));
  let b2c = { rows: [{ n: null }] };
  try {
    b2c = await pool.query(`SELECT count(*)::int AS n FROM "HealthProfile"`);
  } catch {
    /* schema B2C ausente */
  }

  console.log("=== SNAPSHOT AI.EVOLUI (read-only) ===");
  console.log("Total de contas (User):", users.rowCount);
  console.log("Contas ACTIVE:", activeAccounts);
  console.log("Contas pagantes (com receita):", paidCustomers);
  console.log("Influencers/parcerias:", influencers);
  console.log("Pacientes cadastrados:", patients.rows[0].n);
  console.log("Evoluções registradas:", evolutions.rows[0].n);
  console.log("Perfis B2C (Mapa de Saúde):", b2c.rows[0].n);
  console.log("MRR estimado:", brl(mrrTotal));
  console.log("ARR estimado:", brl(mrrTotal * 12));
  console.log("\nDistribuição por plano/intervalo:");
  for (const [k, v] of Object.entries(byPlan).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k}: ${v}`);
  }
  console.log("\nClientes pagantes (nome, plano, início):");
  for (const u of paidUsers.rows) {
    console.log(
      `  - ${u.name ?? "(sem nome)"} <${u.email}> | ${u.plan}/${u.plan_interval ?? "—"} | desde ${new Date(u.createdAt).toISOString().slice(0, 10)} | ${u.stripe_cancel_at_period_end ? "cancelamento agendado" : "ativo"}`,
    );
  }
} finally {
  await pool.end();
}
