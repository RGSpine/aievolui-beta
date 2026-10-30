import type { ReactNode } from "react";

/**
 * Layout neutro do grupo de autenticação.
 *
 * O enquadramento visual (cartão, sombra, largura) é responsabilidade de cada
 * página — `/login` desenha o cartão sobre a foto de fundo e `/register` traz
 * o seu próprio. Assim não existe cartão aninhado nem CSS condicional por
 * atributo definido no cliente, que causava hydration mismatch.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(29,111,184,0.12),transparent_60%)]" />
      <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
        {children}
      </div>
    </div>
  );
}
