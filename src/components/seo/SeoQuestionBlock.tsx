import Link from "next/link";
import { GEO_AUDIENCE_LINKS, GEO_FAQ_BY_AUDIENCE } from "@/lib/seo/geo-content";

type Audience = keyof typeof GEO_FAQ_BY_AUDIENCE;

/**
 * Bloco server-rendered de Q&A + links de intenção.
 * Existe para busca generativa: pergunta real, resposta curta e citação de fonte.
 */
export function SeoQuestionBlock({ audience }: { audience: Audience }) {
  const faqs = GEO_FAQ_BY_AUDIENCE[audience];
  const links = GEO_AUDIENCE_LINKS[audience];

  return (
    <section
      aria-labelledby={`faq-${audience}`}
      className="border-t border-border/60 px-4 py-12 md:py-16"
    >
      <div className="container mx-auto max-w-5xl">
        <h2
          id={`faq-${audience}`}
          className="text-center text-2xl font-bold tracking-tight md:text-3xl"
        >
          Perguntas frequentes
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {faqs.map((faq) => (
            <div key={faq.q} className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-base font-semibold">{faq.q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
            </div>
          ))}
        </div>

        <h2 className="mt-12 text-center text-2xl font-bold tracking-tight md:text-3xl">
          Onde encontrar cada resposta
        </h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="block h-full rounded-xl border border-border bg-card p-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="block text-base font-medium">{link.label}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{link.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
