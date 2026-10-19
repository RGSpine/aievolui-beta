"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageIcon, Loader2, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getMarketplaceShowcaseProfile,
  removeMarketplacePublicPhoto,
  replyShowcaseConversation,
  saveMarketplaceShowcaseProfile,
  uploadMarketplacePublicPhoto,
  type MarketplaceShowcaseData,
  type ShowcaseChatThread,
} from "@/app/actions/marketplace-showcase-profile";
import {
  MARKETPLACE_SPECIALTY_SUGGESTIONS,
  maskProfessionalPublicName,
} from "@/lib/marketplace/display";
import { professionOptions, professionPublicLabel } from "@/lib/profession-options";
import { isShowcaseEligibleProfession } from "@/lib/marketplace/showcase-eligibility";
import { cn } from "@/lib/utils";
import { DualBookingCommand } from "@/components/b2c/DualBookingCommand";

const EMPTY: MarketplaceShowcaseData = {
  enabled: false,
  planAllowed: false,
  showcaseApproved: false,
  allowPatientAgendaBooking: false,
  professionalName: "",
  organizationLabel: null,
  profession: "",
  publicBio: "",
  publicHeadline: "",
  publicSpecialty: "",
  publicAveragePrice: "",
  publicPhotoUrl: null,
  mapsUrl: "",
  officeAddress: "",
  city: "",
  neighborhood: "",
  state: "",
  inquiries: [],
  threads: [],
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

  if (!data) {
    return null;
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
        showcaseApproved: data.showcaseApproved,
        allowPatientAgendaBooking: data.allowPatientAgendaBooking,
        professionalName: data.professionalName,
        profession: data.profession,
        publicBio: data.publicBio,
        publicHeadline: data.publicHeadline,
        publicSpecialty: data.publicSpecialty,
        publicAveragePrice: data.publicAveragePrice,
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
      toast.success(
        result.data.showcaseApproved
          ? "Card publicado na vitrine."
          : "Rascunho salvo. O card continua fora da vitrine.",
      );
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
        <CardTitle className="text-base">Card da vitrine</CardTitle>
        <CardDescription>
          {data.organizationLabel
            ? `Este card é o da ${data.organizationLabel.toLowerCase()} inteira, o login da conta. As pessoas da equipe não aparecem separadas. O nome abaixo é o que o paciente vê.`
            : "Foto, nome, profissão, especialidade, local e bio que o paciente vê. O telefone não entra no card. Antes do login, o nome aparece parcial e o local fica oculto."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {!data.planAllowed ? (
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              Novos cards da vitrine nascem nos planos Premium, Consultório e
              Clínica. Quem já estava cadastrado permanece publicado até
              desmarcar abaixo.
            </p>
          ) : null}
          <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 px-3 py-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-clinical"
              checked={data.showcaseApproved && isShowcaseEligibleProfession(data.profession)}
              disabled={
                !isShowcaseEligibleProfession(data.profession) ||
                (!data.planAllowed && !data.showcaseApproved)
              }
              onChange={(e) => patch("showcaseApproved", e.target.checked)}
            />
            <span className="text-sm">
              <span className="font-medium text-foreground">
                Aparecer na vitrine
              </span>
              <span className="mt-1 block text-muted-foreground">
                {data.organizationLabel
                  ? data.professionalName
                    ? `O paciente vê «${data.professionalName}» por completo.`
                    : "Informe o nome da clínica."
                  : data.professionalName
                    ? `Visitantes veem o nome como «${maskProfessionalPublicName(data.professionalName)}».`
                    : "Informe o nome para o card identificar você."}{" "}
                {isShowcaseEligibleProfession(data.profession)
                  ? data.profession
                    ? `Profissão: ${professionPublicLabel(data.profession)}.`
                    : "Selecione a profissão."
                  : "Estudantes não aparecem na vitrine."}
              </span>
            </span>
          </label>

          <div className="space-y-2">
            <Label htmlFor="showcase-name">
              {data.organizationLabel ? "Nome da clínica" : "Nome"}
            </Label>
            <Input
              id="showcase-name"
              value={data.professionalName}
              onChange={(e) => patch("professionalName", e.target.value)}
              maxLength={160}
              required
              className="min-h-[2.75rem]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-profession">Profissão</Label>
            <select
              id="showcase-profession"
              value={data.profession}
              onChange={(e) => {
                const profession = e.target.value;
                patch("profession", profession);
                if (!isShowcaseEligibleProfession(profession)) {
                  patch("showcaseApproved", false);
                  patch("allowPatientAgendaBooking", false);
                }
              }}
              required
              className="flex min-h-[2.75rem] w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Selecione</option>
              {professionOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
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
              <Label>{data.organizationLabel ? "Foto da clínica" : "Foto profissional"}</Label>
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
            <Label htmlFor="showcase-specialty">Especialidade</Label>
            <Input
              id="showcase-specialty"
              value={data.publicSpecialty}
              onChange={(e) => patch("publicSpecialty", e.target.value)}
              maxLength={120}
              list="showcase-specialty-options"
              placeholder="Ex.: Ortopedia, pilates clínico"
              className="min-h-[2.75rem]"
            />
            <datalist id="showcase-specialty-options">
              {MARKETPLACE_SPECIALTY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-price">Média de valores (opcional)</Label>
            <Input
              id="showcase-price"
              inputMode="decimal"
              value={data.publicAveragePrice}
              onChange={(e) => patch("publicAveragePrice", e.target.value)}
              maxLength={16}
              placeholder="180,00"
              className="min-h-[2.75rem]"
            />
            <p className="text-xs text-muted-foreground">
              Deixe em branco se não quiser mostrar valor no card.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="showcase-bio">Bio</Label>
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
              O paciente logado abre a rota. Quem ainda não entrou não vê o local.
            </p>
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 px-3 py-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-clinical"
              checked={data.allowPatientAgendaBooking}
              onChange={(e) => patch("allowPatientAgendaBooking", e.target.checked)}
            />
            <span className="text-sm">
              <span className="font-medium text-foreground">
                Liberar a agenda para o paciente marcar
              </span>
              <span className="mt-1 block text-muted-foreground">
                Com esta opção, o paciente logado escolhe um horário livre e a
                consulta entra na sua agenda. Sem ela, a marcação fica na conversa.
              </span>
            </span>
          </label>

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
        <div className="mt-5">
          <ShowcaseThreads threads={data.threads} />
        </div>
      </CardContent>
    </Card>
  );
}

function ShowcaseThreads({ threads }: { threads: ShowcaseChatThread[] }) {
  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-sm font-medium text-foreground">Conversas para marcar</p>
      <p className="text-sm text-muted-foreground">
        A mensagem do paciente aparece aqui. Responda para combinar a consulta e
        marque o horário na sua agenda.
      </p>
      {threads.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma conversa ainda.</p>
      ) : (
        <ul className="space-y-4">
          {threads.map((thread) => (
            <li key={thread.patientId}>
              <ShowcaseThreadReply thread={thread} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShowcaseThreadReply({ thread }: { thread: ShowcaseChatThread }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await replyShowcaseConversation({
        patientId: thread.patientId,
        body,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setSent((current) => [...current, body.trim()]);
      setBody("");
      toast.success("Resposta enviada.");
    });
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      <p className="text-sm font-medium text-foreground">{thread.patientName}</p>
      <ul className="space-y-2">
        {thread.messages.map((message) => (
          <li key={message.id} className="text-sm">
            <p className="text-muted-foreground">
              {message.author === "PROFESSIONAL" ? "Você" : thread.patientName}
              <span className="ml-2">
                {new Date(message.createdAt).toLocaleString("pt-BR")}
              </span>
            </p>
            <p className="whitespace-pre-wrap text-foreground">{message.body}</p>
          </li>
        ))}
        {sent.map((text, index) => (
          <li key={`sent-${index}`} className="text-sm">
            <p className="text-muted-foreground">Você</p>
            <p className="whitespace-pre-wrap text-foreground">{text}</p>
          </li>
        ))}
      </ul>
      <DualBookingCommand
        mode="professional"
        patientId={thread.patientId}
        bookings={thread.bookings}
        onChanged={() => router.refresh()}
      />
      <form onSubmit={handleSubmit} className="space-y-2">
        <label className="sr-only" htmlFor={`reply-${thread.patientId}`}>
          Resposta para {thread.patientName}
        </label>
        <textarea
          id={`reply-${thread.patientId}`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={2}
          maxLength={800}
          required
          minLength={2}
          placeholder="Responda para combinar o horário."
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <Button
          type="submit"
          disabled={isPending}
          className="min-h-[2.75rem] bg-clinical text-white hover:bg-clinical/90 hover:text-white"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          Responder
        </Button>
      </form>
    </div>
  );
}
