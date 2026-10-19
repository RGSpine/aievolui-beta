import Link from "next/link";
import { MapPin, Zap } from "lucide-react";
import {
  getMarketplaceShowcaseProfessionals,
  getShowcaseProfessionOptions,
  type ShowcaseAudience,
  type ShowcaseProfessional,
  type ShowcaseSlot,
} from "@/lib/marketplace/showcase-data";
import {
  formatBrl,
  formatSlotChipLabel,
  professionalInitials,
} from "@/lib/marketplace/display";
import { BookAgendaOpeningButton } from "@/components/b2c/BookAgendaOpeningButton";
import { BookShowcaseSlotButton } from "@/components/b2c/BookShowcaseSlotButton";
import { ShowcaseConversation } from "@/components/b2c/ShowcaseConversation";
import { VitrineProfessionFilter } from "@/components/b2c/VitrineProfessionFilter";
import { VitrineSearchForm } from "@/components/b2c/VitrineSearchForm";
import { GuestShowcase } from "@/components/b2c/GuestShowcase";
import { YieldValuesTab } from "@/components/b2c/YieldValuesTab";
import { getShowcasePublicCensus } from "@/lib/marketplace/showcase-census";
import { showcaseSearchIsActive, type ShowcaseSearch } from "@/lib/marketplace/showcase-search";
import { professionPublicLabel } from "@/lib/profession-options";
import { cn } from "@/lib/utils";

type Props = {
  search?: ShowcaseSearch;
  audience?: ShowcaseAudience;
};

/**
 * Server Component — vitrine B2C: cards dos profissionais cadastrados
 * (profissão + bio do Meu perfil) e horários quando houver oferta.
 */
export async function MarketplaceShowcase({
  search,
  audience = "public",
}: Props) {
  const signedIn = audience === "patient";
  const activeSearch = search ? showcaseSearchIsActive(search) : false;
  const [professionals, professionOptions, census] = await Promise.all([
    getMarketplaceShowcaseProfessionals({
      search: signedIn ? search : search ? { ...search, day: null, time: null } : search,
      audience,
    }),
    getShowcaseProfessionOptions(),
    getShowcasePublicCensus(),
  ]);

  if (professionals.length === 0) {
    return (
      <section className="mx-auto w-full max-w-7xl space-y-4">
        <ShowcaseHeader signedIn={signedIn} />
        {signedIn ? <YieldValuesTab /> : null}
        <VitrineTools census={census} signedIn={signedIn} professionOptions={professionOptions} search={search} />
        <div className="clinical-grouped rounded-xl border border-border bg-card p-6 text-center shadow-[var(--shadow-elevation-1)]">
          <p className="text-sm text-muted-foreground">
            {activeSearch
              ? "Nenhum profissional encontrado com essa busca."
              : "Nenhum profissional publicou o card na vitrine ainda."}
          </p>
          {signedIn ? (
            <Link
              href="/buscar"
              className="mt-4 inline-flex min-h-[2.75rem] items-center text-sm font-medium text-clinical hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Buscar perto de mim
            </Link>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              A agenda e a marcação pelo aplicativo pedem conta de paciente.
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <ShowcaseHeader signedIn={signedIn} />
      {signedIn ? <YieldValuesTab /> : null}
      <VitrineTools census={census} signedIn={signedIn} professionOptions={professionOptions} search={search} />
      <p className="text-sm text-muted-foreground">
        {professionals.length === 1
          ? "1 profissional"
          : `${professionals.length} profissionais`}
      </p>
      {signedIn && activeSearch ? (
        <AgendaMatches
          professionals={professionals}
          byTime={Boolean(search?.day)}
        />
      ) : null}
      <ul className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {professionals.map((professional) => (
          <li key={professional.profileId} className="min-w-0">
            <ShowcaseCard professional={professional} signedIn={signedIn} />
          </li>
        ))}
      </ul>
      {signedIn ? (
        <p className="text-center text-sm text-muted-foreground">
          Prefere filtrar por distância e horário?{" "}
          <Link
            href="/buscar"
            className="font-medium text-clinical hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Abrir busca com geolocalização
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function VitrineTools({
  census,
  signedIn,
  professionOptions,
  search,
}: {
  census: Awaited<ReturnType<typeof getShowcasePublicCensus>>;
  signedIn: boolean;
  professionOptions: string[];
  search?: ShowcaseSearch;
}) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
      <div className="min-w-0">
        <GuestShowcase census={census} />
      </div>
      <div className="min-w-0 space-y-4">
        <VitrineSearchForm showAgendaFilters={signedIn} />
        <VitrineProfessionFilter
          options={professionOptions}
          selected={search?.profession ?? ""}
        />
      </div>
    </div>
  );
}

function ShowcaseHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="space-y-1.5">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Vitrine de profissionais
      </h1>
      <p className="text-sm text-muted-foreground">
        {signedIn
          ? "Você está na conta de paciente. A agenda, a conversa e a marcação pelo aplicativo estão liberadas."
          : "Os dados de atendimento estão visíveis. Cidade, bairro e raio são opcionais. A agenda, a conversa e a marcação pelo aplicativo pedem conta de paciente."}
      </p>
    </header>
  );
}

function ShowcaseCard({
  professional,
  signedIn,
}: {
  professional: ShowcaseProfessional;
  signedIn: boolean;
}) {
  const locationLine = [
    professional.neighborhood,
    professional.city,
    professional.state,
  ]
    .filter(Boolean)
    .join(" · ");
  const agendaSlots = professional.agendaOpen
    ? professional.slots.filter((slot) => !slot.yieldActive)
    : [];

  return (
    <article className="clinical-grouped flex h-full flex-col rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
      <div className="flex items-start gap-3">
        <ShowcaseAvatar name={professional.name} src={professional.avatarUrl} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-foreground">
            {professional.name}
          </h2>
          {professional.organizationLabel ? (
            <p className="mt-0.5 text-sm font-medium text-clinical">
              {professional.organizationLabel}
            </p>
          ) : null}
          {professional.profession ? (
            <p className="mt-0.5 text-sm font-medium text-clinical">
              {professionPublicLabel(professional.profession)}
            </p>
          ) : null}
          {professional.specialties[0] ? (
            <p className="mt-0.5 text-sm text-foreground/80">
              {professional.specialties[0]}
            </p>
          ) : null}
          {professional.averagePrice != null ? (
            <p className="mt-0.5 text-sm text-muted-foreground">
              Média de valores {formatBrl(professional.averagePrice)}
            </p>
          ) : null}
          {professional.publicHeadline ? (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {professional.publicHeadline}
            </p>
          ) : null}
          {locationLine || professional.serviceAddress ? (
            <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
              {locationLine ? (
                <p className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-clinical" aria-hidden />
                  <span className="truncate">{locationLine}</span>
                </p>
              ) : null}
              {professional.serviceAddress ? (
                <p className="truncate">{professional.serviceAddress}</p>
              ) : null}
              {professional.distanceKm != null ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  A cerca de {professional.distanceKm.toFixed(1).replace(".", ",")} km
                </p>
              ) : null}
              {professional.mapsUrl ? (
                <a
                  href={professional.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[2.75rem] items-center font-medium text-clinical hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Abrir no mapa
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {professional.publicBio ? (
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-foreground/85">
          {professional.publicBio}
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Descrição ainda não publicada pelo profissional.
        </p>
      )}

      <div className="mt-auto">
      {signedIn && professional.openings.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm font-medium text-foreground">Horários livres na agenda</p>
          <ul className="space-y-2" aria-label="Horários livres na agenda">
            {professional.openings.map((opening) => (
              <li
                key={opening.startAt}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm text-foreground">
                  <span className="font-medium">{formatSlotChipLabel(opening.startAt)}</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    Agenda de {professional.name}
                  </span>
                </span>
                {professional.agendaOpen ? (
                  <BookAgendaOpeningButton
                    profileId={professional.profileId}
                    startAt={opening.startAt}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {professional.agendaOpen ? null : (
            <p className="text-sm text-muted-foreground">
              A marcação direta ainda não está liberada. Envie uma mensagem para combinar.
            </p>
          )}
        </div>
      ) : signedIn && agendaSlots.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm font-medium text-foreground">Horários da agenda</p>
          <ul className="space-y-2" aria-label="Horários da agenda">
            {agendaSlots.map((slot) => (
              <li key={slot.id} className="space-y-2">
                <YieldSlotRow slot={slot} />
                <BookShowcaseSlotButton slotId={slot.id} label="Marcar este horário" />
              </li>
            ))}
          </ul>
        </div>
      ) : signedIn ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
          Nenhum horário livre na agenda neste período. Envie uma mensagem para combinar.
        </p>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
          A agenda, a conversa e a marcação pelo aplicativo são da conta de paciente.{" "}
          <Link
            href="/paciente/login?redirect=/vitrine"
            className="font-medium text-clinical hover:underline"
          >
            Entrar para marcar
          </Link>
        </p>
      )}
      {signedIn ? <ShowcaseConversation profileId={professional.profileId} /> : null}
      </div>
    </article>
  );
}

function AgendaMatches({
  professionals,
  byTime,
}: {
  professionals: ShowcaseProfessional[];
  byTime: boolean;
}) {
  const rows = professionals
    .flatMap((professional) =>
      professional.openings.map((opening) => ({ opening, professional })),
    )
    .sort((a, b) => {
      if (byTime) return a.opening.startAt.localeCompare(b.opening.startAt);
      const name = a.professional.name.localeCompare(b.professional.name, "pt-BR");
      if (name !== 0) return name;
      return a.opening.startAt.localeCompare(b.opening.startAt);
    });
  if (rows.length === 0) return null;
  const visible = rows.slice(0, 40);

  return (
    <section className="space-y-3" aria-labelledby="vitrine-horarios-profissional">
      <h2 id="vitrine-horarios-profissional" className="text-lg font-semibold text-foreground">
        {byTime ? "Horários e o profissional" : "Horários de cada profissional"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {byTime
          ? "Cada horário livre pertence à agenda do profissional que aparece ao lado."
          : "A busca pela área mostra os horários livres da agenda daquele profissional."}
      </p>
      <ul className="space-y-2">
        {visible.map(({ opening, professional }) => (
          <li
            key={`${professional.profileId}-${opening.startAt}`}
            className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                {formatSlotChipLabel(opening.startAt)}
              </p>
              <p className="truncate text-sm text-foreground">{professional.name}</p>
              <p className="truncate text-sm text-clinical">
                {[
                  professional.organizationLabel,
                  professionPublicLabel(professional.profession),
                  professional.specialties[0],
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {professional.agendaOpen ? (
              <BookAgendaOpeningButton
                profileId={professional.profileId}
                startAt={opening.startAt}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {rows.length > visible.length ? (
        <p className="text-sm text-muted-foreground">
          Mostrando {visible.length} de {rows.length} horários. Os demais seguem no card de cada profissional.
        </p>
      ) : null}
    </section>
  );
}

function YieldSlotRow({ slot }: { slot: ShowcaseSlot }) {
  const isYield = slot.yieldActive && slot.discountPrice != null;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5",
        isYield
          ? "border-success/40 bg-success/10"
          : "border-border bg-muted/40",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {isYield ? (
          <Zap className="h-4 w-4 shrink-0 text-success" aria-hidden />
        ) : null}
        <span className="text-sm font-medium text-foreground">
          {formatSlotChipLabel(slot.datetime)}
        </span>
        {isYield ? (
          <span className="rounded-md bg-success/15 px-1.5 py-0.5 text-[11px] font-medium text-success">
            Ociosidade
          </span>
        ) : null}
      </div>
      <div className="flex items-baseline gap-2">
        {isYield ? (
          <>
            <span className="text-xs text-muted-foreground line-through">
              {formatBrl(slot.basePrice)}
            </span>
            <span className="text-sm font-semibold text-success">
              {formatBrl(slot.effectivePrice)}
            </span>
          </>
        ) : (
          <span className="text-sm font-semibold text-foreground">
            {formatBrl(slot.basePrice)}
          </span>
        )}
      </div>
    </div>
  );
}

function ShowcaseAvatar({ name, src }: { name: string; src: string | null }) {
  if (src) {
    return (
      // URL externa — <img> evita remotePatterns do next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        width={56}
        height={56}
        className="h-14 w-14 shrink-0 rounded-full border border-border object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
    >
      {professionalInitials(name)}
    </div>
  );
}
