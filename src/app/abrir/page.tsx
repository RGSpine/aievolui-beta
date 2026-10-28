import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { APP_AREA_COOKIE } from "@/lib/auth/app-area";

export const dynamic = "force-dynamic";

/**
 * Entrada do ícone na tela de início.
 * A sessão permanece. A última área escolhida (Mapa ou consultório) reabre.
 * Sem área gravada: quem tem as duas contas escolhe; só paciente vai ao Mapa.
 */
export default async function AbrirAppPage() {
  let audience: unknown;
  let hasUser = false;
  let area: string | undefined;
  let userId: string | null = null;
  try {
    const jar = await cookies();
    area = jar.get(APP_AREA_COOKIE)?.value;
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    hasUser = Boolean(user);
    userId = user?.id ?? null;
    audience = user?.user_metadata?.audience;
  } catch {
    redirect("/");
  }

  if (!hasUser || !userId) redirect("/");
  if (area === "professional") redirect("/dashboard");
  if (area === "patient") redirect("/mapa-saude");

  const hasPatientLogin = Boolean(
    await prisma.patient.findUnique({
      where: { authUserId: userId },
      select: { id: true },
    }),
  );
  if (hasPatientLogin && audience !== "patient") redirect("/");
  redirect("/mapa-saude");
}
