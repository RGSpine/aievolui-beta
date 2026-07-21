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
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  const pathname = request.nextUrl.pathname;

  /** Sempre injeta x-pathname para o layout do dashboard (hard-block PENDING). */
  function nextWithPath() {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-pathname", pathname);
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  let supabaseResponse = nextWithPath();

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
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/access-session') ||
    pathname.startsWith('/api/agenda') ||
    pathname.startsWith('/api/stripe') ||
    pathname.startsWith('/api/evolution') ||
    pathname.startsWith('/api/integrations') ||
    pathname.startsWith('/auth/') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/register/complete' ||
    pathname === '/reset-password' ||
    pathname === '/forgot-password';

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
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = nextWithPath();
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

    // Autenticado em rotas de auth:
    // - /register → planos (nunca hub livre; evita race do legado Free/Básico)
    // - /login → dashboard (layout faz hard-block se checkout ainda pendente)
    // - /register/complete → deixa passar (preencher perfil profissional)
    // - /reset-password → deixa passar (sessão de recovery para trocar senha)
    if (pathname === "/register/complete" && user && !error) {
      return supabaseResponse;
    }
    if (pathname === "/reset-password" && user && !error) {
      return supabaseResponse;
    }
    if (pathname === "/register" && user && !error) {
      const planosUrl = new URL("/dashboard/planos", request.url);
      planosUrl.searchParams.set("from", "signup");
      return NextResponse.redirect(planosUrl);
    }
    if (pathname === "/login" && user && !error) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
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
