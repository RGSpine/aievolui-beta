import Link from "next/link";
import { formatBrl, formatSlotChipLabel } from "@/lib/marketplace/display";
import { getYieldShowcaseOffers } from "@/lib/marketplace/showcase-data";
import { professionPublicLabel } from "@/lib/profession-options";
import { BookShowcaseSlotButton } from "@/components/b2c/BookShowcaseSlotButton";

export async function YieldValueOffers({ signedIn }: { signedIn: boolean }) {
  const offers = await getYieldShowcaseOffers();

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <header className="space-y-1.5">
        <p className="text-sm text-muted-foreground">
          <Link
            href="/vitrine"
            className="font-medium text-clinical hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Vitrine
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Encontre horários com os melhores valores
        </h1>
        <p className="text-sm text-muted-foreground">
          Horários que o profissional colocou na Gestão de Rendimento, com o valor original e o promocional.
        </p>
      </header>
      {offers.length === 0 ? (
        <div className="clinical-grouped rounded-xl border border-border bg-card p-6 text-center shadow-[var(--shadow-elevation-1)]">
          <p className="text-sm text-muted-foreground">
            Nenhum horário com valor promocional no momento.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {offers.map((offer) => (
            <li
              key={offer.slotId}
              className="clinical-grouped space-y-3 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5"
            >
              <p className="text-sm font-medium text-foreground">
                {formatSlotChipLabel(offer.startAt)}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-sm text-muted-foreground line-through">
                  {formatBrl(offer.basePrice)}
                </span>
                <span className="text-lg font-semibold text-success">
                  {formatBrl(offer.discountPrice)}
                </span>
              </div>
              <div>
                <p className="text-base font-semibold text-foreground">
                  {offer.professionalName}
                </p>
                <p className="text-sm text-clinical">
                  {[
                    offer.organizationLabel,
                    professionPublicLabel(offer.profession),
                    offer.specialty,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {signedIn ? (
                <BookShowcaseSlotButton slotId={offer.slotId} label="Marcar este horário" />
              ) : (
                <Link
                  href="/paciente/login?redirect=/vitrine/melhores-valores"
                  className="inline-flex min-h-[2.75rem] w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Entrar para marcar
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
