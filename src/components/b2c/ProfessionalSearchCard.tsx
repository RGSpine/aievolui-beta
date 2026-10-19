"use client";

import { useState } from "react";
import { ExternalLink, Loader2, MapPin, Zap } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { bookScheduleSlot } from "@/app/actions/marketplace";
import type { MarketplaceProfessional, MarketplaceSlot } from "@/lib/marketplace/schemas";
import {
  formatBrl,
  formatDistanceKm,
  formatSlotChipLabel,
  professionalInitials,
} from "@/lib/marketplace/display";

type Props = {
  professional: MarketplaceProfessional;
  onBooked?: (slotId: string) => void;
};

export function ProfessionalSearchCard({ professional, onBooked }: Props) {
  const router = useRouter();
  const [bookingId, setBookingId] = useState<string | null>(null);

  async function handleBook(slot: MarketplaceSlot) {
    if (bookingId) return;
    setBookingId(slot.id);
    try {
      const result = await bookScheduleSlot({ slotId: slot.id });
      if (!result.success) {
        if (result.error.includes("login")) {
          router.push(
            `/paciente/login?redirect=${encodeURIComponent(`/reservar?slot=${slot.id}`)}`,
          );
          return;
        }
        toast.error(result.error);
        return;
      }
      onBooked?.(slot.id);
      router.push(`/reservar?slot=${encodeURIComponent(slot.id)}`);
    } catch {
      toast.error("Não foi possível reservar este horário.");
    } finally {
      setBookingId(null);
    }
  }

  const locationLine = [
    professional.neighborhood,
    professional.city,
    professional.state,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="clinical-grouped rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)]">
      <div className="flex items-start gap-3">
        <ProfessionalAvatar
          name={professional.name}
          src={professional.avatarUrl}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-foreground">
            {professional.name}
          </h2>
          <p className="truncate text-sm font-medium text-clinical">
            {professional.profession ||
              professional.publicHeadline ||
              professional.specialties[0]?.name ||
              "Especialista"}
          </p>
          {professional.publicHeadline && professional.profession ? (
            <p className="truncate text-sm text-muted-foreground">
              {professional.publicHeadline}
            </p>
          ) : null}
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-clinical" aria-hidden />
            <span>
              {formatDistanceKm(professional.distanceKm)}
              {locationLine ? ` · ${locationLine}` : ""}
            </span>
          </p>
          {professional.mapsUrl ? (
            <a
              href={professional.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex min-h-[2.75rem] items-center gap-1 text-sm font-medium text-clinical hover:underline"
            >
              Ver no mapa
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
      </div>

      {professional.publicBio ? (
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-foreground/85">
          {professional.publicBio}
        </p>
      ) : null}

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Horários disponíveis">
        {professional.slots.map((slot) => (
          <li key={slot.id}>
            <SlotChip
              slot={slot}
              busy={bookingId === slot.id}
              disabled={bookingId != null && bookingId !== slot.id}
              onSelect={() => void handleBook(slot)}
            />
          </li>
        ))}
      </ul>
    </article>
  );
}

function ProfessionalAvatar({ name, src }: { name: string; src: string | null }) {
  const initials = professionalInitials(name);
  if (src) {
    return (
      // URL externa (Google/Supabase) — <img> evita remotePatterns do next/image.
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
      {initials}
    </div>
  );
}

function SlotChip({
  slot,
  busy,
  disabled,
  onSelect,
}: {
  slot: MarketplaceSlot;
  busy: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const isYield = slot.yieldActive && slot.discountPrice != null;

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled || busy}
      className={cn(
        "min-h-[2.75rem] rounded-full border px-3 py-1.5 text-left transition-colors duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-60",
        isYield
          ? "border-success/40 bg-success/10 text-foreground"
          : "border-border bg-muted/60 text-foreground hover:bg-muted",
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium">
        {isYield ? <Zap className="h-3.5 w-3.5 text-success" aria-hidden /> : null}
        {formatSlotChipLabel(slot.datetime)}
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
      </span>
      <span className="mt-0.5 flex items-baseline gap-1.5">
        {isYield ? (
          <>
            <span className="text-[11px] text-muted-foreground line-through">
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
      </span>
    </button>
  );
}
