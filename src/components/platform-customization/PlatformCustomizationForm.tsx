"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPlatformCustomizationLead } from "@/app/actions/platform-customization-lead";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type Props = {
  source: "public" | "dashboard";
  backHref: string;
  backLabel: string;
};

export function PlatformCustomizationForm({ source, backHref, backLabel }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [profileType, setProfileType] = useState<"solo" | "clinica" | "">("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [prefilling, setPrefilling] = useState(source === "dashboard");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (source !== "dashboard") return;

    const supabase = createSupabaseBrowserClient();
    void (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user?.email) setEmail(user.email);
        const metaName = user?.user_metadata?.name;
        if (typeof metaName === "string" && metaName.trim()) {
          setName(metaName.trim());
        }
      } finally {
        setPrefilling(false);
      }
    })();
  }, [source]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !profileType) {
      if (!profileType) toast.error("Selecione se é clínico solo ou clínica.");
      return;
    }

    setLoading(true);
    try {
      const result = await submitPlatformCustomizationLead({
        name,
        email,
        phone,
        profileType,
        description,
        source,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setSent(true);
      window.location.href = result.whatsappUrl;
      toast.success("Abra o WhatsApp e toque em Enviar para concluir.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <Card className="border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="py-10 text-center">
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Obrigado pelo seu interesse!
          </p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Se o WhatsApp não abriu, verifique se o pop-up foi bloqueado e tente novamente.
          </p>
          <Button type="button" className="mt-6" variant="outline" asChild>
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
          <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden />
          Plataforma com a sua cara
        </CardTitle>
        <CardDescription>
          Preencha os dados abaixo. Ao enviar, o WhatsApp abrirá com sua mensagem pronta — basta
          tocar em <strong>Enviar</strong> e nossa equipe retorna pelo seu número.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {prefilling ? (
          <div className="flex items-center justify-center py-12 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="pcl-name">Nome completo</Label>
                <Input
                  id="pcl-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={120}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pcl-email">E-mail</Label>
                <Input
                  id="pcl-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  maxLength={200}
                  autoComplete="email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pcl-phone">WhatsApp</Label>
                <Input
                  id="pcl-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  placeholder="(16) 99999-9999"
                  maxLength={20}
                  autoComplete="tel"
                />
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Você é
              </legend>
              <div className="flex flex-wrap gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                  <input
                    type="radio"
                    name="profileType"
                    value="solo"
                    checked={profileType === "solo"}
                    onChange={() => setProfileType("solo")}
                    className="accent-violet-600"
                  />
                  Clínico solo
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                  <input
                    type="radio"
                    name="profileType"
                    value="clinica"
                    checked={profileType === "clinica"}
                    onChange={() => setProfileType("clinica")}
                    className="accent-violet-600"
                  />
                  Tenho clínica / equipe
                </label>
              </div>
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="pcl-description">
                O que você gostaria de modificar ou implementar?
              </Label>
              <Textarea
                id="pcl-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={20}
                maxLength={4000}
                rows={6}
                placeholder="Ex.: marca branca com meu logo, módulo de teleconsulta, integração com meu ERP, campos extras no prontuário..."
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="submit"
                disabled={loading}
                className="gap-2 bg-violet-600 font-semibold text-white hover:bg-violet-700"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="h-4 w-4" aria-hidden />
                )}
                Enviar pelo WhatsApp
              </Button>
              <Button type="button" variant="ghost" asChild>
                <Link href={backHref}>
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden />
                  {backLabel}
                </Link>
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
