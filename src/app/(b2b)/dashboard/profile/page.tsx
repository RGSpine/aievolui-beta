"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Save, Trash2, AlertTriangle, ImageIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ProfileFiscalSection } from "@/components/dashboard/ProfileFiscalSection";
import { MarketplaceShowcaseProfileCard } from "@/components/dashboard/MarketplaceShowcaseProfileCard";
import { TeamManagementSection } from "@/components/dashboard/team/TeamManagementSection";
import { PushNotificationsToggle } from "@/components/pwa/PushNotificationsToggle";
import { EvolutionDeliveryPreferencesCard } from "@/components/dashboard/EvolutionDeliveryPreferencesCard";
import { AccessSessionsPanel } from "@/components/dashboard/AccessSessionsPanel";
import { professionOptions } from "@/lib/profession-options";
import {
  getMyProfile,
  updateMyProfile,
  deleteMyAccount,
  uploadMyClinicLogo,
  removeMyClinicLogo,
  type ProfileData,
} from "@/app/actions/profile";
import { getCurrentPlan } from "@/app/actions/billing";
import { CancelSubscriptionPanel } from "@/components/stripe/CancelSubscriptionPanel";
import { ManageSubscriptionButton } from "@/components/stripe/ManageSubscriptionButton";

const profileSchema = z.object({
  name: z.string().min(2, "Informe seu nome completo."),
  phone: z.string().optional().or(z.literal("")),
  profession: z.string().min(1, "Selecione sua profissão."),
  councilType: z.string().min(1, "Conselho obrigatório."),
  councilNumber: z.string().optional().or(z.literal("")),
  officeAddress: z.string().optional().or(z.literal("")),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const ddd = digits.slice(0, 2);
  const prefix = digits.slice(2, 7);
  const suffix = digits.slice(7, 11);

  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${ddd}) ${prefix}`.trim();
  return `(${ddd}) ${prefix}-${suffix}`;
};

export default function ProfilePage() {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);
  const [isLogoUploading, setIsLogoUploading] = useState(false);
  const [isLogoRemoving, setIsLogoRemoving] = useState(false);
  const [hasStripeSubscription, setHasStripeSubscription] = useState(false);
  const [canCancelStripeBilling, setCanCancelStripeBilling] = useState(false);
  const [isOwnerLifetimePro, setIsOwnerLifetimePro] = useState(false);
  const [isInfluencer, setIsInfluencer] = useState(false);
  const [currentPeriodEnd, setCurrentPeriodEnd] = useState<Date | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
  });

  const profession = watch("profession");
  const isStudent = profession === "Estudante";

  // Carregar dados do perfil
  useEffect(() => {
    const loadProfile = async () => {
      try {
        const [result, planResult] = await Promise.all([
          getMyProfile(),
          getCurrentPlan(),
        ]);
        
        if (!result.success || !result.profile) {
          toast.error(result.error || "Erro ao carregar perfil");
          router.push("/dashboard");
          return;
        }

        setProfile(result.profile);
        setHasStripeSubscription(planResult.hasStripeSubscription === true);
        setCanCancelStripeBilling(planResult.canCancelStripeBilling === true);
        setIsOwnerLifetimePro(planResult.isOwnerLifetimePro === true);
        setIsInfluencer(planResult.isInfluencer === true);
        setCurrentPeriodEnd(planResult.currentPeriodEnd ?? null);

        // Preencher formulário com dados existentes
        setValue("name", result.profile.name || "");
        setValue("phone", result.profile.phone || "");
        setValue("profession", result.profile.profession || "");
        setValue("councilType", result.profile.councilType || "");
        setValue("councilNumber", result.profile.councilNumber || "");
        setValue("officeAddress", result.profile.officeAddress || "");
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);
        toast.error("Erro ao carregar perfil");
      } finally {
        setIsLoading(false);
      }
    };

    loadProfile();
  }, [router, setValue]);

  // Atualizar conselho quando profissão mudar
  useEffect(() => {
    if (profession) {
      const selected = professionOptions.find((item) => item.value === profession);
      if (selected) {
        setValue("councilType", selected.council);
      }
    }
  }, [profession, setValue]);

  const handleClinicLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append("clinicLogo", file);
      const result = await uploadMyClinicLogo(fd);
      if (!result.success) {
        toast.error(result.error || "Erro ao enviar logo");
        return;
      }
      setProfile((prev) =>
        prev ? { ...prev, clinicLogoUrl: result.clinicLogoUrl ?? null } : prev
      );
      router.refresh();
      toast.success("Logo atualizada. Ela será usada na Nova Evolução e em documentos.");
    } catch (e) {
      console.error(e);
      toast.error("Erro ao enviar logo");
    } finally {
      setIsLogoUploading(false);
    }
  };

  const handleRemoveClinicLogo = async () => {
    setIsLogoRemoving(true);
    try {
      const result = await removeMyClinicLogo();
      if (!result.success) {
        toast.error(result.error || "Erro ao remover logo");
        return;
      }
      setProfile((prev) => (prev ? { ...prev, clinicLogoUrl: null } : prev));
      router.refresh();
      toast.success("Logo removida do perfil.");
    } catch (e) {
      console.error(e);
      toast.error("Erro ao remover logo");
    } finally {
      setIsLogoRemoving(false);
    }
  };

  const onSubmit = async (data: ProfileFormValues) => {
    try {
      const result = await updateMyProfile({
        name: data.name,
        phone: data.phone,
        profession: data.profession,
        councilType: data.councilType,
        councilNumber: data.councilNumber,
        officeAddress: data.officeAddress,
      });

      if (!result.success) {
        toast.error(result.error || "Erro ao salvar alterações");
        return;
      }

      toast.success("Perfil atualizado com sucesso!");
    } catch (error) {
      console.error("Erro ao salvar:", error);
      toast.error("Erro inesperado ao salvar");
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteMyAccount();

      if (!result.success) {
        toast.error(result.error || "Erro ao deletar conta");
        setIsDeleting(false);
        return;
      }

      // Mostrar tela de despedida
      setIsDeleted(true);
    } catch (error) {
      console.error("Erro ao deletar:", error);
      toast.error("Erro inesperado ao deletar conta");
      setIsDeleting(false);
    }
  };

  // Tela de conta deletada
  if (isDeleted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Card className="max-w-md w-full bg-card border-border">
          <CardContent className="pt-8 pb-8 text-center space-y-6">
            <div className="text-6xl">😢</div>
            <h1 className="text-2xl font-bold text-foreground">
              Que pena que você está indo...
            </h1>
            <p className="text-muted-foreground">
              Mas te desejamos boa sorte na sua jornada!
            </p>
            <p className="text-muted-foreground">
              Caso queira voltar, será um prazer te receber novamente.
            </p>
            <Link href="/register">
              <Button className="w-full bg-primary hover:bg-primary/90 mt-4">
                Clique aqui para se cadastrar novamente
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Carregando perfil...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Meu Perfil
          </h1>
          <p className="text-muted-foreground">
            Visualize e edite seus dados cadastrais
          </p>
        </div>

        <div className="mb-6 space-y-4">
          <PushNotificationsToggle />
          {profile ? (
            <EvolutionDeliveryPreferencesCard
              autoDownloadNewEvolution={profile.autoDownloadNewEvolution}
              emailNewEvolution={profile.emailNewEvolution}
              onChange={(next) =>
                setProfile((prev) => (prev ? { ...prev, ...next } : prev))
              }
            />
          ) : null}
          <AccessSessionsPanel />
        </div>

        {/* Formulário */}
        <Card className="bg-card border-border mb-8">
          <CardHeader>
            <CardTitle className="text-foreground">Dados Pessoais</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* E-mail (readonly) */}
              <div className="space-y-2">
                <Label className="text-foreground/90">E-mail</Label>
                <Input
                  type="email"
                  value={profile?.email || ""}
                  readOnly
                  className="bg-muted border-border text-muted-foreground cursor-not-allowed"
                />
                <p className="text-xs text-muted-foreground">O e-mail não pode ser alterado</p>
              </div>

              {/* Nome */}
              <div className="space-y-2">
                <Label htmlFor="name" className="text-foreground/90">
                  Nome Completo *
                </Label>
                <Input
                  id="name"
                  type="text"
                  className="bg-card border-border  text-foreground "
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              {/* Telefone */}
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-foreground/90">
                  Celular (Opcional)
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="(11) 99999-9999"
                  className="bg-card border-border  text-foreground "
                  {...register("phone", {
                    onChange: (e) => {
                      e.target.value = formatPhone(e.target.value);
                    },
                  })}
                />
              </div>

              {/* Profissão e Conselho */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="profession" className="text-foreground/90">
                    Profissão *
                  </Label>
                  <select
                    id="profession"
                    className="w-full h-10 rounded-md border border-border  bg-card px-3 py-2 text-foreground focus:ring-2 focus:ring-primary focus:border-primary"
                    {...register("profession")}
                  >
                    <option value="" className="bg-card">Selecione...</option>
                    {professionOptions.map((option) => (
                      <option key={option.value} value={option.value} className="bg-card">
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {errors.profession && (
                    <p className="text-xs text-destructive">{errors.profession.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="councilType" className="text-foreground/90">
                    Conselho
                  </Label>
                  <Input
                    id="councilType"
                    type="text"
                    readOnly
                    className="bg-muted border-border text-muted-foreground cursor-not-allowed"
                    {...register("councilType")}
                  />
                </div>
              </div>

              {/* Número do Conselho */}
              <div className="space-y-2">
                <Label htmlFor="councilNumber" className="text-foreground/90">
                  Número do Conselho {!isStudent && "*"}
                </Label>
                <Input
                  id="councilNumber"
                  type="text"
                  placeholder="Ex: 123456"
                  className="bg-card border-border  text-foreground "
                  {...register("councilNumber")}
                />
                {errors.councilNumber && (
                  <p className="text-xs text-destructive">{errors.councilNumber.message}</p>
                )}
              </div>

              {/* Local de Atendimento */}
              <div className="space-y-2">
                <Label htmlFor="officeAddress" className="text-foreground/90">
                  Local de Atendimento (Opcional)
                </Label>
                <Input
                  id="officeAddress"
                  type="text"
                  placeholder="Clínica, hospital ou consultório"
                  className="bg-card border-border  text-foreground "
                  {...register("officeAddress")}
                />
              </div>

              {/* Botão Salvar */}
              <Button
                type="submit"
                disabled={isSubmitting || !isDirty}
                className="w-full bg-primary hover:bg-primary/90"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Salvar Alterações
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <TeamManagementSection />

        <MarketplaceShowcaseProfileCard />

        <ProfileFiscalSection profession={profession ?? profile?.profession ?? null} />

        {/* Logo profissional — mesma URL usada em Nova Evolução / gerar documento */}
        <Card className="bg-card border-border mb-8">
          <CardHeader>
            <CardTitle className="text-foreground flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-primary" />
              Logo profissional (opcional)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              A logo é guardada no seu perfil e preenchida automaticamente nos dados profissionais da{" "}
              <strong className="text-foreground">Nova Evolução</strong> (novos
              pacientes e pacientes já cadastrados), quando existir.
            </p>

            {profile?.clinicLogoUrl ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted p-1">
                  {/* URL pública do Storage; <img> evita remotePatterns do next/image */}
                  <img
                    key={profile.clinicLogoUrl}
                    src={profile.clinicLogoUrl}
                    alt="Pré-visualização da sua logo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleClinicLogoChange}
                    disabled={isLogoUploading}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLogoUploading || isLogoRemoving}
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full sm:w-auto border-border"
                  >
                    {isLogoUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        A enviar…
                      </>
                    ) : (
                      "Substituir logo"
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isLogoUploading || isLogoRemoving}
                    onClick={handleRemoveClinicLogo}
                    className="w-full sm:w-auto text-muted-foreground hover:text-destructive"
                  >
                    {isLogoRemoving ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        A remover…
                      </>
                    ) : (
                      "Remover logo"
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleClinicLogoChange}
                  disabled={isLogoUploading}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLogoUploading}
                  onClick={() => logoInputRef.current?.click()}
                  className="border-border"
                >
                  {isLogoUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      A enviar…
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-4 w-4 mr-2" />
                      Carregar logo
                    </>
                  )}
                </Button>
              </div>
            )}

            <p className="text-xs text-muted-foreground dark:text-muted-foreground">
              PNG, JPEG, WebP ou GIF · máximo 2 MB
            </p>
          </CardContent>
        </Card>

        {/* Assinatura Stripe */}
        <div id="assinatura" className="scroll-mt-24 space-y-4">
          {canCancelStripeBilling && !isOwnerLifetimePro && !isInfluencer ? (
            <>
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground text-base">Assinatura</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Altere cartão, faturas ou cancele pelo portal Stripe, ou cancele
                    diretamente abaixo no AI.Evolui.
                  </p>
                  {hasStripeSubscription ? <ManageSubscriptionButton /> : null}
                </CardContent>
              </Card>
              <CancelSubscriptionPanel
                hasStripeSubscription
                currentPeriodEnd={currentPeriodEnd}
                onCanceled={async (cancelResult) => {
                  if (cancelResult.endedTrialImmediately || !cancelResult.cancelAtPeriodEnd) {
                    setHasStripeSubscription(false);
                    setCanCancelStripeBilling(false);
                    setCurrentPeriodEnd(null);
                  }
                  router.push("/dashboard/planos?billing=updated");
                }}
              />
            </>
          ) : (
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground text-base">Assinatura</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {isOwnerLifetimePro ? (
                  <p className="text-sm text-muted-foreground">
                    Conta da plataforma (PREMIUM vitalício): não há assinatura Stripe
                    para cancelar. Veja os planos disponíveis para outros perfis.
                  </p>
                ) : isInfluencer ? (
                  <p className="text-sm text-muted-foreground">
                    Acesso via parceria: não há assinatura Stripe para cancelar.
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma assinatura Stripe ativa nesta conta. Para assinar ou
                    alterar o plano, abra a página de planos.
                  </p>
                )}
                <Button variant="outline" className="w-full border-border" asChild>
                  <Link href="/dashboard/planos">Ver planos</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Seção Deletar Conta */}
        <Card className="bg-card border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Zona de Perigo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!showDeleteConfirm ? (
              <div className="space-y-4">
                <p className="text-muted-foreground text-sm">
                  Ao deletar sua conta, você perderá acesso a todas as suas evoluções e dados de pacientes.
                  {hasStripeSubscription
                    ? " A assinatura e o cliente na Stripe serão cancelados automaticamente para evitar cobranças."
                    : null}
                </p>
                <Button
                  onClick={() => setShowDeleteConfirm(true)}
                  variant="outline"
                  className="w-full border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Deletar Minha Conta
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4">
                  <h3 className="text-destructive font-semibold mb-2">
                    Você tem certeza que quer deletar?
                  </h3>
                  <p className="text-muted-foreground text-sm mb-3">
                    Esta ação apaga seus dados no AI.Evolui
                    {hasStripeSubscription
                      ? " e cancela imediatamente a assinatura/customer na Stripe (incluindo teste grátis, sem cobrança)."
                      : "."}
                  </p>
                  <p className="text-muted-foreground text-sm mb-3">
                    Você perderá os benefícios de:
                  </p>
                  <ul className="text-muted-foreground text-sm space-y-1 mb-4">
                    <li>• Acesso ilimitado à IA para transcrições</li>
                    <li>• Histórico completo de evoluções</li>
                    <li>• Organização de pacientes e prontuários</li>
                    <li>• Atualizações e novas funcionalidades gratuitas</li>
                    <li>• Suporte prioritário para usuários cadastrados</li>
                  </ul>
                </div>

                <div className="flex gap-3">
                  <Button
                    onClick={() => setShowDeleteConfirm(false)}
                    variant="outline"
                    className="flex-1 border-border text-muted-foreground "
                  >
                    Voltar
                  </Button>
                  <Button
                    onClick={handleDeleteAccount}
                    disabled={isDeleting}
                    className="flex-1 bg-destructive hover:bg-destructive/90"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Deletando...
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4 mr-2" />
                        Sim, deletar
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
