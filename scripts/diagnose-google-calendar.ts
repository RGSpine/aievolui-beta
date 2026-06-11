/**
 * Diagnóstico OAuth Google Agenda (env + amostra de contas no Prisma).
 * Uso: npx tsx scripts/diagnose-google-calendar.ts
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { PrismaClient } from "@prisma/client";

loadEnvFromProjectRoot();

function mask(value: string | undefined): string {
  if (!value?.trim()) return "(ausente)";
  const v = value.trim();
  if (v.length <= 8) return "***";
  return `${v.slice(0, 4)}…${v.slice(-4)}`;
}

async function main() {
  const hasGoogleClientId = Boolean(process.env.AUTH_GOOGLE_ID?.trim());
  const hasGoogleClientSecret = Boolean(process.env.AUTH_GOOGLE_SECRET?.trim());
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET?.trim());
  const authUrl =
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    null;

  console.log("=== Google Agenda — diagnóstico de ambiente ===\n");
  console.log("AUTH_GOOGLE_ID:     ", hasGoogleClientId ? mask(process.env.AUTH_GOOGLE_ID) : "(ausente)");
  console.log("AUTH_GOOGLE_SECRET: ", hasGoogleClientSecret ? "(definido)" : "(ausente)");
  console.log("AUTH_SECRET:        ", hasAuthSecret ? "(definido)" : "(ausente)");
  console.log("AUTH_URL / NEXTAUTH:", authUrl ?? "(ausente — usar origin do deploy)");
  console.log(
    "\nOAuth configurado:  ",
    hasGoogleClientId && hasGoogleClientSecret && hasAuthSecret ? "SIM" : "NÃO",
  );

  if (!process.env.DATABASE_URL?.trim()) {
    console.log("\nDATABASE_URL ausente — a amostra Prisma foi ignorada.");
    return;
  }

  const prisma = new PrismaClient();
  try {
    try {
      const googleAccounts = await prisma.account.findMany({
        where: { provider: "google" },
        select: {
          id: true,
          userId: true,
          scope: true,
          refresh_token: true,
          expires_at: true,
          user: { select: { email: true, authUserId: true } },
        },
        take: 20,
        orderBy: { id: "desc" },
      });

      console.log(`\n=== Contas Google no Prisma (últimas ${googleAccounts.length}) ===`);
      if (googleAccounts.length === 0) {
        console.log("Nenhuma conta google em Account — utilizadores ainda não clicaram em Conectar Google.");
      } else {
        for (const a of googleAccounts) {
          const hasCalendar = (a.scope ?? "").includes("calendar");
          const hasRefresh = Boolean(a.refresh_token);
          console.log(
            `- userId=${a.userId} email=${a.user.email ?? "?"} authUserId=${a.user.authUserId ? "sim" : "não"} calendarScope=${hasCalendar ? "sim" : "não"} refresh=${hasRefresh ? "sim" : "não"}`,
          );
        }
      }

      const withCalendar = googleAccounts.filter((a) => (a.scope ?? "").includes("calendar")).length;
      const withRefresh = googleAccounts.filter((a) => a.refresh_token).length;
      console.log(
        `\nResumo amostra: ${withCalendar}/${googleAccounts.length} com escopo calendar, ${withRefresh}/${googleAccounts.length} com refresh_token.`,
      );

      const linkedUserIds = [
        ...new Set(
          googleAccounts
            .filter((a) => (a.scope ?? "").includes("calendar") && a.refresh_token)
            .map((a) => a.userId),
        ),
      ];

      if (linkedUserIds.length > 0) {
        const unsynced = await prisma.appointment.findMany({
          where: {
            professionalUserId: { in: linkedUserIds },
            status: { not: "CANCELLED" },
            googleCalendarEventId: null,
            startAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
          },
          select: {
            id: true,
            startAt: true,
            professionalUserId: true,
            patient: { select: { name: true } },
          },
          take: 15,
          orderBy: { startAt: "asc" },
        });

        console.log(`\n=== Marcações recentes SEM googleCalendarEventId (últimos 7 dias) ===`);
        if (unsynced.length === 0) {
          console.log("Nenhuma — todas as marcações recentes têm ID Google ou não há marcações.");
        } else {
          for (const ap of unsynced) {
            console.log(
              `- id=${ap.id} start=${ap.startAt.toISOString()} paciente=${ap.patient.name}`,
            );
          }
          console.log(
            "\nSe existirem aqui após criar marcação: push imediato falhou — use Sincronizar tudo ou redeploy com await no sync.",
          );
        }
      }
    } catch (dbErr) {
      console.log(
        "\nPrisma: não foi possível consultar a base (rede ou DATABASE_URL).",
      );
      console.log(dbErr instanceof Error ? dbErr.message : String(dbErr));
      return;
    }

    console.log(
      "\nProdução: confirme as mesmas variáveis no painel Vercel e o redirect URI:",
    );
    console.log("  https://<seu-dominio>/api/auth/callback/google");
    console.log("Fluxo de ligação: GET /api/integrations/google/connect (sessão Supabase ativa).");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
