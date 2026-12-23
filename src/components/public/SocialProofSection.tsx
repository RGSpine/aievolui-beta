import { ShieldCheck, Quote, Star } from "lucide-react";
import { getPublicSocialProof } from "@/lib/feedback/public-data";
import Link from "next/link";

/**
 * Seção pública de prova social (números agregados + depoimentos aprovados).
 *
 * REGRA: não há placeholder. Se não existir depoimento aprovado com
 * consentimento explícito (e não revogado), `getPublicSocialProof` devolve
 * `null` e esta seção NÃO é renderizada (retorna null).
 */
function formatInt(n: number): string {
  return n.toLocaleString("pt-BR");
}

export async function SocialProofSection() {
  const proof = await getPublicSocialProof();
  if (!proof) return null;

  const { stats, testimonials } = proof;

  return (
    <section
      id="prova-social"
      aria-labelledby="prova-social-title"
      className="border-t border-border bg-background py-12"
    >
      <div className="container mx-auto max-w-5xl px-4">
        <div className="text-center">
          <h2 id="prova-social-title" className="text-2xl font-bold text-foreground">
            Quem usa a AI.Evolui
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Depoimentos reais de profissionais, com autorização de exibição.
          </p>
        </div>

        <dl className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-4 text-center">
            <dt className="text-xs text-muted-foreground">Profissionais cadastrados</dt>
            <dd className="mt-1 text-2xl font-bold text-foreground">
              {formatInt(stats.professionalsRegistered)}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 text-center">
            <dt className="text-xs text-muted-foreground">Documentos gerados por IA</dt>
            <dd className="mt-1 text-2xl font-bold text-foreground">
              {formatInt(stats.documentsGenerated)}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 text-center">
            <dt className="text-xs text-muted-foreground">Minutos de áudio processados</dt>
            <dd className="mt-1 text-2xl font-bold text-foreground">
              {formatInt(stats.audioMinutesProcessed)}
            </dd>
          </div>
        </dl>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {testimonials.map((t) => (
            <figure
              key={t.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            >
              <blockquote className="text-sm text-foreground/90">
                <Quote className="mb-2 h-4 w-4 text-primary" aria-hidden />
                {t.comment ? t.comment : "Recomenda a AI.Evolui."}
              </blockquote>
              <figcaption className="mt-4 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  <span className="font-medium text-foreground">{t.authorName}</span>
                  {[t.profession, t.city].filter(Boolean).length > 0
                    ? ` · ${[t.profession, t.city].filter(Boolean).join(" · ")}`
                    : ""}
                </span>
                <span className="inline-flex items-center gap-1" aria-label={`Nota ${t.rating} de 10`}>
                  <Star className="h-3.5 w-3.5 fill-current text-primary" aria-hidden />
                  {t.rating}/10
                </span>
              </figcaption>
            </figure>
          ))}
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          Exibido somente com autorização dos profissionais e aprovação prévia.{" "}
          <Link href="/privacidade" className="underline hover:text-foreground">
            Privacidade
          </Link>
        </p>
      </div>
    </section>
  );
}
