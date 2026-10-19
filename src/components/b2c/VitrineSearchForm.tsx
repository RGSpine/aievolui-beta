"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const TEXT_FIELDS = ["profissao", "especialidade", "cidade", "bairro"] as const;
const RADIUS_OPTIONS = [5, 10, 25, 50] as const;

export function VitrineSearchForm({ showAgendaFilters = false }: { showAgendaFilters?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [locating, setLocating] = useState(false);
  const [profession, setProfession] = useState(searchParams.get("profissao") ?? "");
  const [specialty, setSpecialty] = useState(searchParams.get("especialidade") ?? "");
  const [city, setCity] = useState(searchParams.get("cidade") ?? "");
  const [neighborhood, setNeighborhood] = useState(searchParams.get("bairro") ?? "");
  const [day, setDay] = useState(searchParams.get("dia") ?? "");
  const [time, setTime] = useState(searchParams.get("horario") ?? "");
  const [radiusKm, setRadiusKm] = useState<number | null>(
    numberOrNull(searchParams.get("raio")),
  );

  useEffect(() => {
    setProfession(searchParams.get("profissao") ?? "");
    setSpecialty(searchParams.get("especialidade") ?? "");
    setCity(searchParams.get("cidade") ?? "");
    setNeighborhood(searchParams.get("bairro") ?? "");
    setDay(searchParams.get("dia") ?? "");
    setTime(searchParams.get("horario") ?? "");
    setRadiusKm(numberOrNull(searchParams.get("raio")));
  }, [searchParams]);

  function push(next: URLSearchParams) {
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `/vitrine?${qs}` : "/vitrine");
    });
  }

  function buildParams(coords?: { latitude: number; longitude: number }) {
    const params = new URLSearchParams(searchParams.toString());
    const values: Record<(typeof TEXT_FIELDS)[number], string> = {
      profissao: profession.trim(),
      especialidade: specialty.trim(),
      cidade: city.trim(),
      bairro: neighborhood.trim(),
    };
    for (const key of TEXT_FIELDS) {
      const value = values[key];
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("regiao");
    if (showAgendaFilters && day) {
      params.set("dia", day);
      if (time) params.set("horario", time);
      else params.delete("horario");
    } else {
      params.delete("dia");
      params.delete("horario");
    }
    if (radiusKm && coords) {
      params.set("raio", String(radiusKm));
      params.set("lat", coords.latitude.toFixed(5));
      params.set("lng", coords.longitude.toFixed(5));
    } else {
      params.delete("raio");
      params.delete("lat");
      params.delete("lng");
    }
    return params;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!radiusKm) {
      push(buildParams());
      return;
    }
    if (!navigator.geolocation) {
      toast.error("Seu navegador não oferece geolocalização. Use cidade ou bairro.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        push(
          buildParams({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }),
        );
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          toast.error("Permita a localização ou busque por cidade e bairro.");
          return;
        }
        toast.error("Não foi possível obter sua localização.");
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  function clearSearch() {
    setProfession("");
    setSpecialty("");
    setCity("");
    setNeighborhood("");
    setDay("");
    setTime("");
    setRadiusKm(null);
    const params = new URLSearchParams(searchParams.toString());
    for (const key of [...TEXT_FIELDS, "regiao", "dia", "horario", "raio", "lat", "lng"]) {
      params.delete(key);
    }
    push(params);
  }

  const hasSearch = [...TEXT_FIELDS, "dia", "raio"].some((key) => searchParams.get(key));
  const busy = pending || locating;

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="vitrine-profissao">Profissão</Label>
          <Input
            id="vitrine-profissao"
            value={profession}
            onChange={(event) => setProfession(event.target.value)}
            maxLength={80}
            placeholder="Ex.: fisioterapeuta"
            className="min-h-[2.75rem]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vitrine-especialidade">Especialidade</Label>
          <Input
            id="vitrine-especialidade"
            value={specialty}
            onChange={(event) => setSpecialty(event.target.value)}
            maxLength={80}
            placeholder="Ex.: ortopedia"
            className="min-h-[2.75rem]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vitrine-cidade">Cidade</Label>
          <Input
            id="vitrine-cidade"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            maxLength={80}
            placeholder="Opcional"
            className="min-h-[2.75rem]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vitrine-bairro">Bairro</Label>
          <Input
            id="vitrine-bairro"
            value={neighborhood}
            onChange={(event) => setNeighborhood(event.target.value)}
            maxLength={80}
            placeholder="Opcional"
            className="min-h-[2.75rem]"
          />
        </div>
        {showAgendaFilters ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="vitrine-dia">Dia</Label>
              <Input
                id="vitrine-dia"
                type="date"
                value={day}
                onChange={(event) => setDay(event.target.value)}
                className="min-h-[2.75rem]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vitrine-horario">Horário</Label>
              <Input
                id="vitrine-horario"
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                disabled={!day}
                className="min-h-[2.75rem]"
              />
            </div>
          </>
        ) : null}
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground">
          Raio a partir de você
        </legend>
        <p className="text-xs text-muted-foreground">
          Opcional. Só profissionais com endereço de atendimento cadastrado entram neste raio.
        </p>
        <div className="flex flex-wrap gap-2">
          {RADIUS_OPTIONS.map((option) => {
            const selected = radiusKm === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => setRadiusKm(selected ? null : option)}
                className={cn(
                  "min-h-[2.75rem] rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                {option} km
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          disabled={busy}
          className="min-h-[2.75rem] bg-clinical text-white hover:bg-clinical/90 hover:text-white"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : radiusKm ? (
            <MapPin className="h-4 w-4" aria-hidden />
          ) : (
            <Search className="h-4 w-4" aria-hidden />
          )}
          {radiusKm ? "Buscar neste raio" : "Buscar"}
        </Button>
        {hasSearch ? (
          <Button type="button" variant="outline" className="min-h-[2.75rem]" onClick={clearSearch}>
            Limpar busca
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function numberOrNull(value: string | null): number | null {
  const parsed = Number(value);
  return RADIUS_OPTIONS.find((option) => option === parsed) ?? null;
}
