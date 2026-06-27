import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rotas que requerem autenticação
const PROTECTED_ROUTES = ["/dashboard", "/admin"];

const SENSITIVE_API_PREFIXES = [
  "/api/evolution",
  "/api/stripe",
  "/api/agenda",
  "/api/office-finance",
  "/api/finance-agent",
  "/api/metrics",
  "/api/patients",
  "/api/v1",
  "/api/admin",
] as const;

function isSensitivePath(pathname: string): boolean {
  if (PROTECTED_ROUTES.some((route) => pathname.startsWith(route))) return true;
  if (pathname.startsWith("/auth/")) return true;
  if (pathname === "/login" || pathname === "/register") return true;
  return SENSITIVE_API_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (process.env.NODE_ENV === "production" && isSensitivePath(pathname)) {
      console.error(
        JSON.stringify({
          event: "security.misconfig_supabase",
          path: pathname,
        }),
      );
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Serviço indisponível. Configuração de autenticação ausente." },
          { status: 503 },
        );
      }
      const url = new URL("/login", request.url);
      url.searchParams.set("error", "config");
      return NextResponse.redirect(url);
    }
    console.warn("[Proxy] Supabase não configurado - variáveis de ambiente ausentes");
    return supabaseResponse;
  }

  // Rotas que precisam de refresh de sessão Supabase (evita timeout em estáticas)
  const needsAuthCheck =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/api/access-session') ||
    pathname.startsWith('/api/agenda') ||
    pathname.startsWith('/api/stripe') ||
    pathname.startsWith('/api/evolution') ||
    pathname.startsWith('/api/integrations') ||
    pathname.startsWith('/auth/') ||
    pathname === '/login' ||
    pathname === '/register';

  if (!needsAuthCheck) {
    return supabaseResponse;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Atualiza os cookies no request (para Server Components/Actions lerem)
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          // Recria a response com os headers atualizados do request
          supabaseResponse = NextResponse.next({
            request,
          });
          // Atualiza os cookies na response (para o browser receber)
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });

    const { data: { session } } = await supabase.auth.getSession();
    const { data: { user }, error } = await supabase.auth.getUser();

    if (!session && process.env.NODE_ENV === 'production' && pathname.startsWith('/dashboard')) {
      console.log(`[Proxy] Sessão ausente em ${pathname}`);
    }

    const isProtectedRoute = PROTECTED_ROUTES.some(route => pathname.startsWith(route));

    if (isProtectedRoute && (!user || error)) {
      if (process.env.NODE_ENV === 'production') {
        console.log(`[Proxy] Redirecionando usuário não autenticado de ${pathname} para /`);
      }
      const url = new URL("/login", request.url);
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
    }

    const isAuthRoute = pathname === '/login' || pathname === '/register';
    if (isAuthRoute && user && !error) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (process.env.NODE_ENV === 'production' && pathname.startsWith('/dashboard')) {
      console.log(`[Proxy] Path: ${pathname}, User: ${user?.email || 'null'}, Error: ${error?.message || 'none'}`);
    }
  } catch (err) {
    console.error("[Proxy] Erro ao atualizar sessão:", err);
    const isProtectedRoute = PROTECTED_ROUTES.some(route => pathname.startsWith(route));
    if (isProtectedRoute) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  return supabaseResponse;
}

// Obs: `config.matcher` do middleware fica em middleware.ts (Next.js não permite reexportar `config`).
