"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Save, Trash2, AlertTriangle, ImageIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import {
  getMyProfile,
  updateMyProfile,
  deleteMyAccount,
  uploadMyClinicLogo,
  removeMyClinicLogo,
  type ProfileData,
} from "@/app/actions/profile";

const professionOptions = [
  { label: "Cirurgião-Dentista", value: "Cirurgiao-Dentista", council: "CRO" },
  { label: "Enfermeiro", value: "Enfermeiro", council: "COREN" },
  { label: "Estudante", value: "Estudante", council: "Acadêmico" },
  { label: "Fisioterapeuta", value: "Fisioterapeuta", council: "CREFITO" },
  { label: "Fonoaudiólogo", value: "Fonoaudiologo", council: "CREFON" },
  { label: "Médico", value: "Medico", council: "CRM" },
  { label: "Nutricionista", value: "Nutricionista", council: "CRN" },
  { label: "Profissional de Educação Física", value: "Educacao-Fisica", council: "CREF" },
  { label: "Psicólogo", value: "Psicologo", council: "CRP" },
  { label: "Terapeuta Ocupacional", value: "Terapeuta-Ocupacional", council: "CREFITO" },
  { label: "Veterinário", value: "Veterinario", council: "CRMV" },
];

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
        const result = await getMyProfile();
        
        if (!result.success || !result.profile) {
          toast.error(result.error || "Erro ao carregar perfil");
          router.push("/dashboard");
          return;
        }

        setProfile(result.profile);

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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4">
        <Card className="max-w-md w-full bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="pt-8 pb-8 text-center space-y-6">
            <div className="text-6xl">😢</div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Que pena que você está indo...
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              Mas te desejamos boa sorte na sua jornada!
            </p>
            <p className="text-slate-300">
              Caso queira voltar, será um prazer te receber novamente.
            </p>
            <Link href="/register">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white mt-4">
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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Carregando perfil...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>
          
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Meu Perfil
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            Visualize e edite seus dados cadastrais
          </p>
        </div>

        {/* Formulário */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader>
            <CardTitle className="text-slate-900 dark:text-slate-100">Dados Pessoais</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* E-mail (readonly) */}
              <div className="space-y-2">
                <Label className="text-slate-700 dark:text-slate-300">E-mail</Label>
                <Input
                  type="email"
                  value={profile?.email || ""}
                  readOnly
                  className="bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 cursor-not-allowed"
                />
                <p className="text-xs text-slate-500">O e-mail não pode ser alterado</p>
              </div>

              {/* Nome */}
              <div className="space-y-2">
                <Label htmlFor="name" className="text-slate-700 dark:text-slate-300">
                  Nome Completo *
                </Label>
                <Input
                  id="name"
                  type="text"
                  className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-rose-400">{errors.name.message}</p>
                )}
              </div>

              {/* Telefone */}
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-slate-700 dark:text-slate-300">
                  Celular (Opcional)
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="(11) 99999-9999"
                  className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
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
                  <Label htmlFor="profession" className="text-slate-700 dark:text-slate-300">
                    Profissão *
                  </Label>
                  <select
                    id="profession"
                    className="w-full h-10 rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    {...register("profession")}
                  >
                    <option value="" className="bg-white dark:bg-slate-950">Selecione...</option>
                    {professionOptions.map((option) => (
                      <option key={option.value} value={option.value} className="bg-white dark:bg-slate-950">
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {errors.profession && (
                    <p className="text-xs text-rose-400">{errors.profession.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="councilType" className="text-slate-700 dark:text-slate-300">
                    Conselho
                  </Label>
                  <Input
                    id="councilType"
                    type="text"
                    readOnly
                    className="bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 cursor-not-allowed"
                    {...register("councilType")}
                  />
                </div>
              </div>

              {/* Número do Conselho */}
              <div className="space-y-2">
                <Label htmlFor="councilNumber" className="text-slate-700 dark:text-slate-300">
                  Número do Conselho {!isStudent && "*"}
                </Label>
                <Input
                  id="councilNumber"
                  type="text"
                  placeholder="Ex: 123456"
                  className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
                  {...register("councilNumber")}
                />
                {errors.councilNumber && (
                  <p className="text-xs text-rose-400">{errors.councilNumber.message}</p>
                )}
              </div>

              {/* Local de Atendimento */}
              <div className="space-y-2">
                <Label htmlFor="officeAddress" className="text-slate-700 dark:text-slate-300">
                  Local de Atendimento (Opcional)
                </Label>
                <Input
                  id="officeAddress"
                  type="text"
                  placeholder="Clínica, hospital ou consultório"
                  className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
                  {...register("officeAddress")}
                />
              </div>

              {/* Botão Salvar */}
              <Button
                type="submit"
                disabled={isSubmitting || !isDirty}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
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

        {/* Logo profissional — mesma URL usada em Nova Evolução / gerar documento */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader>
            <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-blue-500" />
              Logo profissional (opcional)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              A logo é guardada no seu perfil e preenchida automaticamente nos dados profissionais da{" "}
              <strong className="text-slate-800 dark:text-slate-200">Nova Evolução</strong> (novos
              pacientes e pacientes já cadastrados), quando existir.
            </p>

            {profile?.clinicLogoUrl ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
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
                    className="w-full sm:w-auto border-slate-300 dark:border-slate-600"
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
                    className="w-full sm:w-auto text-slate-600 dark:text-slate-400 hover:text-rose-500"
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
                  className="border-slate-300 dark:border-slate-600"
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

            <p className="text-xs text-slate-500 dark:text-slate-500">
              PNG, JPEG, WebP ou GIF · máximo 2 MB
            </p>
          </CardContent>
        </Card>

        {/* Seção Deletar Conta */}
        <Card className="bg-white dark:bg-slate-900 border-red-500/30">
          <CardHeader>
            <CardTitle className="text-red-400 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Zona de Perigo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!showDeleteConfirm ? (
              <div className="space-y-4">
                <p className="text-slate-600 dark:text-slate-400 text-sm">
                  Ao deletar sua conta, você perderá acesso a todas as suas evoluções e dados de pacientes.
                </p>
                <Button
                  onClick={() => setShowDeleteConfirm(true)}
                  variant="outline"
                  className="w-full border-red-500/50 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Deletar Minha Conta
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                  <h3 className="text-red-400 font-semibold mb-2">
                    Você tem certeza que quer deletar?
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 text-sm mb-3">
                    Você perderá os benefícios de:
                  </p>
                  <ul className="text-slate-600 dark:text-slate-400 text-sm space-y-1 mb-4">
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
                    className="flex-1 border-slate-700 text-slate-300 hover:bg-slate-800"
                  >
                    Voltar
                  </Button>
                  <Button
                    onClick={handleDeleteAccount}
                    disabled={isDeleting}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white"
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
