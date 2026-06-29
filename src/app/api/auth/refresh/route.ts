import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/** Renova a sessão Supabase via cookies httpOnly (sem SDK no browser). */
export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/auth/refresh]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
