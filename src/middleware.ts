import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rotas que requerem autenticação
const PROTECTED_ROUTES = ['/dashboard'];

// Rotas públicas (não requerem autenticação)
const PUBLIC_ROUTES = ['/', '/login', '/register', '/auth', '/api/auth'];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Se Supabase não está configurado, apenas continua
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[Middleware] Supabase não configurado - variáveis de ambiente ausentes");
    return response;
  }

  const pathname = request.nextUrl.pathname;

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value,
            ...options,
          });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value: "",
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value: "",
            ...options,
          });
        },
      },
    });

    // Atualiza a sessão (refresh token se necessário)
    // Isso é CRÍTICO para manter a sessão ativa
    const { data: { user }, error } = await supabase.auth.getUser();

    // Verificar se a rota é protegida
    const isProtectedRoute = PROTECTED_ROUTES.some(route => pathname.startsWith(route));
    
    // Se a rota é protegida e o usuário NÃO está autenticado, redirecionar para a página inicial
    if (isProtectedRoute && (!user || error)) {
      // Log para debug
      if (process.env.NODE_ENV === 'production') {
        console.log(`[Middleware] Redirecionando usuário não autenticado de ${pathname} para /`);
      }
      
      // Redirecionar para a página inicial
      const redirectUrl = new URL('/', request.url);
      return NextResponse.redirect(redirectUrl);
    }

    // Se o usuário está autenticado e tenta acessar login/register, redirecionar para dashboard
    const isAuthRoute = pathname === '/login' || pathname === '/register';
    if (isAuthRoute && user && !error) {
      const redirectUrl = new URL('/dashboard', request.url);
      return NextResponse.redirect(redirectUrl);
    }

    // Log para debug em produção
    if (process.env.NODE_ENV === 'production' && pathname.startsWith('/dashboard')) {
      console.log(`[Middleware] Path: ${pathname}, User: ${user?.email || 'null'}, Error: ${error?.message || 'none'}`);
    }

  } catch (error) {
    console.error("[Middleware] Erro ao atualizar sessão:", error);
    
    // Em caso de erro, se for rota protegida, redirecionar para página inicial
    const isProtectedRoute = PROTECTED_ROUTES.some(route => pathname.startsWith(route));
    if (isProtectedRoute) {
      const redirectUrl = new URL('/', request.url);
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files (images, etc)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
