"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { professionOptions } from "@/lib/profession-options";
import { isShowcaseEligibleProfession } from "@/lib/marketplace/showcase-eligibility";
import { cn } from "@/lib/utils";

const RADIUS_OPTIONS = [5, 10, 25, 50] as const;

export function PatientSearchHome() {
  const router = useRouter();
  const [specialty, setSpecialty] = useState("");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);

  function go(coords?: { latitude: number; longitude: number }) {
    const params = new URLSearchParams();
    if (specialty.trim()) params.set("profissao", specialty.trim());
    if (city.trim()) params.set("cidade", city.trim());
    if (neighborhood.trim()) params.set("bairro", neighborhood.trim());
    if (radiusKm && coords) {
      params.set("raio", String(radiusKm));
      params.set("lat", coords.latitude.toFixed(5));
      params.set("lng", coords.longitude.toFixed(5));
    }
    const qs = params.toString();
    router.push(qs ? `/vitrine?${qs}` : "/vitrine");
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!radiusKm) {
      go();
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
        go({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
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

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Você quer marcar uma consulta?
          </h1>
          <p className="text-sm text-muted-foreground">
            Veja profissionais, foto, descrição e local sem entrar na conta. Cidade, bairro e raio são opcionais. A agenda e a marcação pelo aplicativo pedem conta de paciente.
          </p>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="specialty">Profissão</Label>
            <select
              id="specialty"
              value={specialty}
              onChange={(event) => setSpecialty(event.target.value)}
              className="h-11 min-h-[2.75rem] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">Todas</option>
              {professionOptions
                .filter((item) => isShowcaseEligibleProfession(item.value))
                .map((item) => (
                  <option key={item.value} value={item.label}>
                    {item.label}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cidade">Cidade</Label>
              <Input
                id="cidade"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                maxLength={80}
                placeholder="Opcional"
                className="min-h-[2.75rem]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bairro">Bairro</Label>
              <Input
                id="bairro"
                value={neighborhood}
                onChange={(event) => setNeighborhood(event.target.value)}
                maxLength={80}
                placeholder="Opcional"
                className="min-h-[2.75rem]"
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Raio</legend>
            <p className="text-xs text-muted-foreground">
              Opcional. O profissional só aparece no raio se o endereço de atendimento estiver cadastrado.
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

          <Button type="submit" disabled={locating} className="min-h-[2.75rem] w-full" variant="clinical">
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : radiusKm ? (
              <MapPin className="h-4 w-4" aria-hidden />
            ) : (
              <Search className="h-4 w-4" aria-hidden />
            )}
            {radiusKm ? "Buscar neste raio" : "Ver profissionais"}
          </Button>
        </form>
      </section>
    </div>
  );
}
