import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { getCaseStudyBySlug } from "@/lib/feedback/cases";

/**
 * Template de case study real — `/cases/[slug]`.
 *
 * Problema → Solução → Resultado. Só existe caso publicado quando há um slug
 * cadastrado em `src/lib/feedback/cases.ts` (com autorização); qualquer outro
 * slug cai em 404. Nada de conteúdo fictício.
 */
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const study = getCaseStudyBySlug(slug);
  if (!study) {
    return { title: "Case não encontrado | AI.Evolui", robots: { index: false } };
  }
  return {
    title: `${study.title} | AI.Evolui`,
    description: study.sections.problem.paragraphs[0]?.slice(0, 160) ?? study.title,
    alternates: { canonical: `/cases/${study.slug}` },
  };
}

export default async function CaseStudyPage({ params }: PageProps) {
  const { slug } = await params;
  const study = getCaseStudyBySlug(slug);
  if (!study) notFound();

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Voltar
        </Link>

        <header className="mt-6">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Case study · {study.profession}
            {study.city ? ` · ${study.city}` : ""}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-foreground md:text-4xl">
            {study.title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {study.clientName} · {study.period}
          </p>
        </header>

        {study.metrics && study.metrics.length > 0 ? (
          <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {study.metrics.map((m) => (
              <div key={m.label} className="rounded-xl border border-border bg-card p-4 text-center">
                <dt className="text-xs text-muted-foreground">{m.label}</dt>
                <dd className="mt-1 text-2xl font-bold text-foreground">{m.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        <div className="mt-10 space-y-10">
          <section>
            <h2 className="text-xl font-semibold text-foreground">Problema</h2>
            <div className="mt-3 space-y-3 text-foreground/90">
              {study.sections.problem.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Solução</h2>
            <div className="mt-3 space-y-3 text-foreground/90">
              {study.sections.solution.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground">Resultado</h2>
            <div className="mt-3 space-y-3 text-foreground/90">
              {study.sections.result.paragraphs.map((p, i) => (
                <p key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span>{p}</span>
                </p>
              ))}
            </div>
          </section>
        </div>

        <footer className="mt-12 border-t border-border pt-6 text-xs text-muted-foreground">
          Publicado com autorização do profissional em {study.authorizedAt}.
        </footer>
      </div>
    </main>
  );
}
