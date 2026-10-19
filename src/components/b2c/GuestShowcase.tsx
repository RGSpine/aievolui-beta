import type { CensusBar, ShowcasePublicCensus } from "@/lib/marketplace/showcase-census";

export function GuestShowcase({ census }: { census: ShowcasePublicCensus }) {
  return (
    <div className="grid gap-4">
      <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)]">
        <p className="text-sm text-muted-foreground">Profissionais na vitrine</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
          {census.total}
        </p>
      </div>
      <CensusChart
        title="Por profissão"
        empty="Nenhuma profissão informada ainda."
        items={census.professions}
      />
      <CensusChart
        title="Por cidade e região"
        empty="Nenhuma cidade informada ainda."
        items={census.places}
      />
    </div>
  );
}

function CensusChart({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: CensusBar[];
}) {
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)]">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li key={item.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-foreground">{item.label}</span>
                <span className="shrink-0 font-medium text-foreground">{item.count}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.max(8, Math.round((item.count / max) * 100))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
