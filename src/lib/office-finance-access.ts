import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import type { User as AuthUser } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { canUseOfficeFinance } from "@/lib/plan-limits";

export const OFFICE_FINANCE_PLAN_ERROR =
  "Consultório financeiro disponível no plano Premium ou superior. Faça upgrade para continuar.";

export type OfficeFinanceAccessResult =
  | { ok: true; userId: string }
  | { ok: false; error: string };

async function authUserFromBearer(): Promise<AuthUser | null> {
  let authorization: string | null = null;
  try {
    authorization = (await headers()).get("authorization");
  } catch {
    return null;
  }
  const match = authorization ? /^Bearer\s+(.+)$/i.exec(authorization.trim()) : null;
  const token = match?.[1]?.trim() ?? "";
  if (!token) return null;
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Gate server-side: autenticação + plano Premium/Consultório/Clínica. */
export async function requireOfficeFinanceUser(): Promise<OfficeFinanceAccessResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: cookieUser },
    error: authError,
  } = await supabase.auth.getUser();

  const authUser = !authError && cookieUser ? cookieUser : await authUserFromBearer();
  if (!authUser) {
    return { ok: false, error: "Não autenticado." };
  }

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
    },
    select: { id: true, plan: true, email: true, isInfluencer: true },
  });

  if (!dbUser?.id) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  if (!canUseOfficeFinance(dbUser.plan, dbUser.email, dbUser.isInfluencer)) {
    return { ok: false, error: OFFICE_FINANCE_PLAN_ERROR };
  }

  return { ok: true, userId: dbUser.id };
}
