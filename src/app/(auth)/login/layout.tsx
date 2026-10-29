import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Mesmas imagens da home do profissional (mobile + desktop). */
const BACKGROUND_MOBILE = "/imagem%20de%20fundo%20p%C3%A1gina%20profissional%20mobile%20teste.jpg";
const BACKGROUND_DESKTOP = "/imagem%20de%20fundo%20p%C3%A1gina%20profissional.jpg";

export default function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate" data-login-background>
      {/* Fundo idêntico à página inicial do profissional (desktop, mobile e navegador). */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
        <Image
          src={BACKGROUND_MOBILE}
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-center md:hidden"
        />
        <Image
          src={BACKGROUND_DESKTOP}
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="hidden object-cover object-center md:block"
        />
        <div className="absolute inset-0 bg-[#0c1222]/22" />
      </div>

      {/* O cartão do formulário precisa ficar acima do fundo fixo. */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
