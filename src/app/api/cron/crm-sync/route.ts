import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { syncCancelScheduledFromStripe } from "@/lib/crm/cancel-scheduled";
import { syncAllCrmAccounts } from "@/lib/crm/sync-account";
import { prisma } from "@/lib/prisma";

export const maxDuration = 300;

function authorizeCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Cron diário: reconcilia cancel_at_period_end na Stripe + recalcula health/alertas CRM.
 * Auth: Authorization Bearer CRON_SECRET.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const stripeTouched = await syncCancelScheduledFromStripe();
    const synced = await syncAllCrmAccounts();

    const [openCritical, cancelScheduled] = await Promise.all([
      prisma.crmAlert.count({
        where: {
          status: { in: ["OPEN", "ACKNOWLEDGED"] },
          severity: "CRITICAL",
        },
      }),
      prisma.user.count({
        where: { stripeCancelAtPeriodEnd: true, isInfluencer: false },
      }),
    ]);

    const result = {
      stripeTouched,
      synced,
      openCritical,
      cancelScheduled,
    };

    logger.info("Cron crm-sync concluído", {
      feature: "api/cron/crm-sync",
      ...result,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    logger.error("Cron crm-sync falhou", {
      feature: "api/cron/crm-sync",
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro interno." },
      { status: 500 },
    );
  }
}
