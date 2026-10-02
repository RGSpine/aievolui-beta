"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ImageIcon, Loader2, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getMarketplaceShowcaseProfile,
  removeMarketplacePublicPhoto,
  saveMarketplaceShowcaseProfile,
  uploadMarketplacePublicPhoto,
  type MarketplaceShowcaseData,
} from "@/app/actions/marketplace-showcase-profile";
import { cn } from "@/lib/utils";

const EMPTY: MarketplaceShowcaseData = {
  enabled: false,
  planAllowed: false,
  publicBio: "",
  publicHeadline: "",
  publicPhotoUrl: null,
  mapsUrl: "",
  officeAddress: "",
  city: "",
  neighborhood: "",
  state: "",
};

export function MarketplaceShowcaseProfileCard() {
  const photoRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<MarketplaceShowcaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    void getMarketplaceShowcaseProfile().then((result) => {
      if (result.success) setData(result.data);
      else setData(EMPTY);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <Card className="clinical-grouped bg-card">
        <CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Carregando vitrine…
        </CardContent>
      </Card>
    );
  }

  if (!data?.planAllowed) {
    return (
      <Card className="clinical-grouped border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base">Vitrine para pacientes</CardTitle>
          <CardDescription>
            Foto, bio e localização da consulta aparecem na busca pública de
            horários. Disponível nos planos Premium, Consultório e Clínica.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="min-h-[2.75rem]">
            <Link href="/dashboard/upgrade?feature=yield-management">
              Ver planos Premium
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  function patch<K extends keyof MarketplaceShowcaseData>(
    key: K,
    value: MarketplaceShowcaseData[K],
  ) {
    setData((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    startTransition(async () => {
      const result = await saveMarketplaceShowcaseProfile({
        publicBio: data.publicBio,
        publicHeadline: data.publicHeadline,
        mapsUrl: data.mapsUrl,
        officeAddress: data.officeAddress,
        city: data.city,
        neighborhood: data.neighborhood,
        state: data.state,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setData(result.data);
      toast.success("Vitrine atualizada. Os leads verão estas informações na busca.");
    });
  }

  async function handlePhoto(file: File | null) {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const fd = new FormData();
      fd.set("publicPhoto", file);
      const result = await uploadMarketplacePublicPhoto(fd);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setData((prev) =>
        prev ? { ...prev, publicPhotoUrl: result.publicPhotoUrl } : prev,
      );
      toast.success("Foto profissional enviada.");
    } finally {
      setPhotoBusy(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  async function handleRemovePhoto() {
    setPhotoBusy(true);
    try {
      const result = await removeMarketplacePublicPhoto();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setData((prev) => (prev ? { ...prev, publicPhotoUrl: null } : prev));
      toast.success("Foto removida da vitrine.");
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <Card className="clinical-grouped border-clinical/25 bg-card">
      <CardHeader>
        <CardTitle className="text-base">Vitrine para pacientes (marketplace)</CardTitle>
        <CardDescription>
          Estas informações aparecem em /buscar para quem procura consulta — sem
          login. Não faz parte do cadastro inicial; só quem usa Gestão Inteligente.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div
              className={cn(
                "flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted",
              )}
            >
              {data.publicPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={data.publicPhotoUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon className="h-8 w-8 text-muted-foreground" aria-hidden />
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <Label>Foto profissional</Label>
              <input
                ref={photoRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => void handlePhoto(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[2.75rem]"
                  disabled={photoBusy || isPending}
                  onClick={() => photoRef.current?.click()}
                >
                  {photoBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : null}
                  Enviar foto
                </Button>
                {data.publicPhotoUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-[2.75rem] text-destructive"
                    disabled={photoBusy || isPending}
                    onClick={() => void handleRemovePhoto()}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Remover
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">PNG, JPEG, WebP ou GIF · até 2 MB</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-headline">Frase de destaque</Label>
            <Input
              id="showcase-headline"
              value={data.publicHeadline}
              onChange={(e) => patch("publicHeadline", e.target.value)}
              maxLength={160}
              placeholder="Ex.: Fisioterapia ortopédica e pilates clínico"
              className="min-h-[2.75rem]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-bio">Descrição do atendimento</Label>
            <textarea
              id="showcase-bio"
              value={data.publicBio}
              onChange={(e) => patch("publicBio", e.target.value)}
              maxLength={1200}
              rows={4}
              placeholder="Conte como você atende, para quem é o trabalho e o que o paciente pode esperar."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-address" className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-clinical" aria-hidden />
              Endereço do consultório
            </Label>
            <Input
              id="showcase-address"
              value={data.officeAddress}
              onChange={(e) => patch("officeAddress", e.target.value)}
              maxLength={500}
              placeholder="Rua, número, bairro, cidade — usado na busca por proximidade"
              className="min-h-[2.75rem]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-1">
              <Label htmlFor="showcase-neighborhood">Bairro</Label>
              <Input
                id="showcase-neighborhood"
                value={data.neighborhood}
                onChange={(e) => patch("neighborhood", e.target.value)}
                className="min-h-[2.75rem]"
              />
            </div>
            <div className="space-y-2 sm:col-span-1">
              <Label htmlFor="showcase-city">Cidade</Label>
              <Input
                id="showcase-city"
                value={data.city}
                onChange={(e) => patch("city", e.target.value)}
                className="min-h-[2.75rem]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="showcase-state">UF</Label>
              <Input
                id="showcase-state"
                value={data.state}
                onChange={(e) => patch("state", e.target.value.slice(0, 2))}
                maxLength={2}
                className="min-h-[2.75rem] uppercase"
                placeholder="SP"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-maps">Link do Google Maps (opcional)</Label>
            <Input
              id="showcase-maps"
              type="url"
              value={data.mapsUrl}
              onChange={(e) => patch("mapsUrl", e.target.value)}
              placeholder="https://maps.app.goo.gl/…"
              className="min-h-[2.75rem]"
            />
            <p className="text-xs text-muted-foreground">
              Cole o link «Compartilhar» do Maps. O paciente abre a rota no app.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              type="submit"
              disabled={isPending}
              className="min-h-[2.75rem] bg-clinical text-white hover:bg-clinical/90 hover:text-white"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : null}
              Salvar vitrine
            </Button>
            <Button asChild type="button" variant="outline" className="min-h-[2.75rem]">
              <Link href="/buscar" target="_blank" rel="noreferrer">
                Ver busca pública
              </Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
