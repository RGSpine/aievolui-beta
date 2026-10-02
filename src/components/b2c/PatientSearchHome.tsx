"use client";

import { useState, useTransition } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { searchProfessionals } from "@/app/actions/marketplace";
import type { MarketplaceProfessional } from "@/lib/marketplace/schemas";
import { MARKETPLACE_SPECIALTY_SUGGESTIONS } from "@/lib/marketplace/display";
import { ProfessionalSearchCard } from "@/components/b2c/ProfessionalSearchCard";

const RADIUS_OPTIONS = [5, 10, 25, 50] as const;

export function PatientSearchHome() {
  const [specialty, setSpecialty] = useState("");
  const [radiusKm, setRadiusKm] = useState<(typeof RADIUS_OPTIONS)[number]>(10);
  const [results, setResults] = useState<MarketplaceProfessional[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const [locating, setLocating] = useState(false);

  function removeBookedSlot(slotId: string) {
    setResults((current) =>
      current
        ?.map((professional) => ({
          ...professional,
          slots: professional.slots.filter((slot) => slot.id !== slotId),
        }))
        .filter((professional) => professional.slots.length > 0) ?? null,
    );
  }

  function runSearch(coords: { latitude: number; longitude: number }) {
    const trimmed = specialty.trim();
    if (!trimmed) {
      toast.error("Informe a especialidade.");
      return;
    }

    startTransition(async () => {
      const result = await searchProfessionals({
        latitude: coords.latitude,
        longitude: coords.longitude,
        specialty: trimmed,
        radiusKm,
      });
      if (!result.success) {
        toast.error(result.error);
        setResults([]);
        return;
      }
      setResults(result.data);
      if (result.data.length === 0) {
        toast.message("Nenhum horário disponível neste raio.");
      }
    });
  }

  function handleNearMe() {
    if (!navigator.geolocation) {
      toast.error("Seu navegador não oferece geolocalização.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        runSearch({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          toast.error("Permita o acesso à localização para buscar perto de você.");
          return;
        }
        toast.error("Não foi possível obter sua localização.");
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  const busy = isPending || locating;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Você quer marcar uma consulta?
          </h1>
          <p className="text-sm text-muted-foreground">
            Veja profissionais próximos, foto, descrição e localização. Horários
            em destaque verde têm desconto de ociosidade. Conta só na hora de
            reservar.
          </p>
        </div>

        <form
          className="mt-5 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleNearMe();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="specialty">Especialidade</Label>
            <select
              id="specialty"
              value={specialty}
              onChange={(event) => setSpecialty(event.target.value)}
              className="h-11 min-touch w-full rounded-md border border-input bg-background px-3 text-sm text-foreground md:text-base"
            >
              <option value="">Selecione</option>
              {MARKETPLACE_SPECIALTY_SUGGESTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Raio</legend>
            <div className="flex flex-wrap gap-2">
              {RADIUS_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRadiusKm(option)}
                  className={`min-h-[2.75rem] rounded-full border px-3 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    radiusKm === option
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-muted"
                  }`}
                >
                  {option} km
                </button>
              ))}
            </div>
          </fieldset>

          <Button
            type="submit"
            disabled={busy}
            className="min-h-[2.75rem] w-full"
            variant="clinical"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <MapPin className="h-4 w-4" aria-hidden />
            )}
            Buscar perto de mim
          </Button>
        </form>
      </section>

      {results ? (
        <section className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Search className="h-4 w-4" aria-hidden />
            {results.length === 1
              ? "1 profissional encontrado"
              : `${results.length} profissionais encontrados`}
          </div>
          {results.map((professional) => (
            <ProfessionalSearchCard
              key={professional.profileId}
              professional={professional}
              onBooked={removeBookedSlot}
            />
          ))}
        </section>
      ) : null}
    </div>
  );
}
