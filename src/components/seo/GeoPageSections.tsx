import Link from "next/link";
import type { ReactNode } from "react";
import { BackNavLink } from "@/components/navigation/BackNav";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Casca das páginas públicas de conteúdo (GEO) — SSR, sem interação. */
export function GeoPageShell({
  eyebrow,
  h1,
  lead,
  lastReviewed,
  children,
  cta,
}: {
  eyebrow: string;
  h1: string;
  lead: string;
  lastReviewed: string;
  children: ReactNode;
  cta?: ReactNode;
}) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-10 md:py-14">
      <BackNavLink href="/" />
      <header className="mt-6">
        <p className="text-sm font-medium tracking-wide text-primary">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
          {h1}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground md:text-lg">{lead}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          Revisado em {lastReviewed}. Conteúdo informativo, não substitui avaliação clínica.
        </p>
      </header>
      <div className="mt-8 space-y-10">{children}</div>
      {cta ? <div className="mt-10">{cta}</div> : null}
    </article>
  );
}

/** Resposta direta — parágrafo inicial que assistentes tendem a citar. */
export function GeoDirectAnswer({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Resposta direta" className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Resposta direta</h2>
      <p className="mt-2 text-base leading-relaxed">{children}</p>
    </section>
  );
}

export function GeoSection({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items: readonly string[];
  ordered?: boolean;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <List
        className={cn(
          "mt-3 space-y-2 pl-5 text-base leading-relaxed",
          ordered ? "list-decimal" : "list-disc",
        )}
      >
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </List>
    </section>
  );
}

export function GeoDecisionGuide({
  items,
}: {
  items: readonly { situation: string; choice: string; href: string }[];
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">Qual caminho escolher</h2>
      <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
        {items.map((item) => (
          <li key={item.situation}>
            <Link
              href={item.href}
              className="flex flex-col gap-1 px-4 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-sm text-muted-foreground">{item.situation}</span>
              <span className="text-base font-medium">{item.choice}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GeoFaqList({
  faqs,
  title = "Perguntas frequentes",
}: {
  faqs: readonly { q: string; a: string }[];
  title?: string;
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 space-y-3">
        {faqs.map((faq) => (
          <details
            key={faq.q}
            className="rounded-xl border border-border bg-card px-4 py-3"
          >
            <summary className="cursor-pointer text-base font-medium">{faq.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function GeoRelatedLinks({
  title = "Continue navegando",
  links,
}: {
  title?: string;
  links: readonly { href: string; label: string; hint?: string }[];
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="block h-full rounded-xl border border-border bg-card p-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block text-base font-medium">{link.label}</span>
              {link.hint ? (
                <span className="mt-1 block text-sm text-muted-foreground">{link.hint}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GeoCta({ label, href }: { label: string; href: string }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Ver na prática</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Teste a plataforma com dados próprios, sem compromisso.
      </p>
      <Button asChild className="mt-4 bg-primary text-primary-foreground hover:bg-primary/90">
        <Link href={href}>{label}</Link>
      </Button>
    </section>
  );
}
