"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { BackNavLink } from "@/components/navigation/BackNav";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { signupAction } from "@/app/actions/auth";
import { professionOptions } from "@/lib/profession-options";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { AuthDivider } from "@/components/auth/AuthDivider";
import { stashPostSignupLogin } from "@/lib/auth/post-signup-login";
import { isGoogleAuthAllowlistedEmail } from "@/lib/auth/google-auth-allowlist";
import { trackSignUp } from "@/lib/analytics/ga";
import { OpenInSafariBanner } from "@/components/auth/OpenInSafariBanner";
import {
  hardNavigate,
  waitForAuthSession,
} from "@/lib/auth/ensure-session-client";

const POST_SIGNUP_PLANOS_PATH = "/dashboard/planos?from=signup";

const registerSchema = z
  .object({
    fullName: z.string().min(2, "Informe seu nome completo."),
    email: z.string().email("Informe um e-mail válido."),
    phone: z.string().optional().or(z.literal("")),
    password: z.string().min(6, "A senha deve ter no mínimo 6 caracteres."),
    confirmPassword: z.string().min(6, "Confirme sua senha."),
    profession: z.string().min(1, "Selecione sua profissão."),
    councilType: z.string().min(1, "Conselho obrigatório."),
    councilNumber: z.string().optional().or(z.literal("")),
    officeAddress: z.string().optional().or(z.literal("")),
    clinicLogo: z.any().optional(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Você deve aceitar os Termos de Uso e a Política de Privacidade para continuar.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  })
  .superRefine((data, ctx) => {
    if (data.profession !== "Estudante" && !data.councilNumber?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe o número do conselho.",
        path: ["councilNumber"],
      });
    }
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const ddd = digits.slice(0, 2);
  const prefix = digits.slice(2, 7);
  const suffix = digits.slice(7, 11);

  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${ddd}) ${prefix}`.trim();
  return `(${ddd}) ${prefix}-${suffix}`;
};

const STORAGE_KEY = "register_form_data";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      profession: "",
      councilType: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const profession = watch("profession");
  const emailValue = watch("email");
  const isStudent = profession === "Estudante";
  const showGoogleAuth = isGoogleAuthAllowlistedEmail(emailValue);

  // Carregar dados salvos do sessionStorage ao montar
  useEffect(() => {
    const savedData = sessionStorage.getItem(STORAGE_KEY);
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        Object.keys(parsed).forEach((key) => {
          if (key !== "clinicLogo" && key !== "password" && key !== "confirmPassword") {
            setValue(key as keyof RegisterFormValues, parsed[key]);
          }
        });
      } catch (e) {
        console.error("Erro ao recuperar dados do formulário:", e);
      }
    }
  }, [setValue]);

  // Salvar dados no sessionStorage ao clicar no link de termos
  const saveFormData = () => {
    const currentData = getValues();
    const dataToSave = {
      fullName: currentData.fullName || "",
      email: currentData.email || "",
      phone: currentData.phone || "",
      profession: currentData.profession || "",
      councilType: currentData.councilType || "",
      councilNumber: currentData.councilNumber || "",
      officeAddress: currentData.officeAddress || "",
      acceptTerms: currentData.acceptTerms || false,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  };

  // Limpar sessionStorage após cadastro bem-sucedido
  const clearFormData = () => {
    sessionStorage.removeItem(STORAGE_KEY);
  };

  useEffect(() => {
    const selected = professionOptions.find((item) => item.value === profession);
    setValue("councilType", selected?.council ?? "");
  }, [profession, setValue]);

  const onSubmit = async (data: RegisterFormValues) => {
    try {
      // Guarda credenciais antes do redirect do Server Action (pré-preenche Login pós-Stripe).
      stashPostSignupLogin(data.email, data.password);

      const formData = new FormData();
      formData.append("fullName", data.fullName);
      formData.append("email", data.email);
      formData.append("phone", data.phone ?? "");
      formData.append("password", data.password);
      formData.append("profession", data.profession);
      formData.append("councilType", data.councilType);
      formData.append("councilNumber", data.councilNumber ?? "");
      formData.append("officeAddress", data.officeAddress ?? "");

      const logoFile = data.clinicLogo?.[0];
      if (logoFile) {
        formData.append("clinicLogo", logoFile);
      }

      const result = await signupAction(formData);
      // Em sucesso: navigation full-page (não redirect() do Server Action).
      // Garante que Set-Cookie da sessão exista antes do GET /dashboard/planos.
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível criar sua conta.");
        return;
      }

      clearFormData();
      trackSignUp("email");
      const planosUrl = result.redirectTo ?? POST_SIGNUP_PLANOS_PATH;
      toast.success("Dados salvos! Escolha seu plano para concluir o cadastro.");

      const sessionOk = await waitForAuthSession();
      if (!sessionOk) {
        toast.error(
          "Conta criada, mas a sessão não fixou neste navegador. Abra o Safari (fora do WhatsApp/Instagram), faça login e escolha o plano.",
          { duration: 12000 },
        );
        hardNavigate(`/login?email=${encodeURIComponent(data.email)}&reason=session_expired`);
        return;
      }

      hardNavigate(planosUrl);
      return;
    } catch (error) {
      // redirect() do Next não é mais usado no signup — qualquer throw é erro real.
      console.error("Erro ao cadastrar:", error);
      toast.error("Erro inesperado ao cadastrar.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <BackNavLink href="/" />
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold text-foreground">Criar conta</h1>
        <p className="text-sm text-muted-foreground">
          Complete seus dados para acessar o AI.Evolui
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Os dados profissionais aqui preenchidos serão automaticamente inseridos em cada evolução gerada, agilizando seu trabalho.
        </p>
      </div>

      <OpenInSafariBanner />

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName" className="text-foreground/90">
              Nome Completo *
            </Label>
            <Input
              id="fullName"
              type="text"
              placeholder="Digite seu nome completo"
             
              {...register("fullName")}
            />
            {errors.fullName && (
              <p className="text-xs text-destructive">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-foreground/90">
              E-mail *
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="voce@email.com"
             
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>
        </div>

        {showGoogleAuth ? (
          <div className="space-y-3">
            <GoogleSignInButton intent="signup" label="Cadastrar com Google" />
            <p className="text-center text-xs text-muted-foreground">
              Nome e e-mail vêm do Google; profissão, conselho e logo você preenche na próxima etapa.
            </p>
            <AuthDivider />
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="phone" className="text-foreground/90">
              Celular (Opcional)
            </Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="(11) 99999-9999"
             
              {...register("phone", {
                onChange: (event) => {
                  event.target.value = formatPhone(event.target.value);
                },
              })}
            />
            {errors.phone && (
              <p className="text-xs text-destructive">{errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-foreground/90">
              Senha *
            </Label>
            <div className="relative">
              <Input
                id="password"
                placeholder="Crie uma senha segura"
                autoComplete="new-password"
                className="pr-10"
                {...register("password")}
                type={showPassword ? "text" : "password"}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="confirmPassword" className="text-foreground/90">
              Confirmar Senha *
            </Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                placeholder="Repita sua senha"
                autoComplete="new-password"
                className="pr-10"
                {...register("confirmPassword")}
                type={showConfirmPassword ? "text" : "password"}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showConfirmPassword ? "Ocultar confirmação de senha" : "Mostrar confirmação de senha"}
                aria-pressed={showConfirmPassword}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs text-destructive">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="officeAddress" className="text-foreground/90">
              Local de Atendimento (Opcional)
            </Label>
            <Input
              id="officeAddress"
              type="text"
              placeholder="Endereço do consultório/clínica"
             
              {...register("officeAddress")}
            />
            {errors.officeAddress && (
              <p className="text-xs text-destructive">
                {errors.officeAddress.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="profession" className="text-foreground/90">
              Profissão
            </Label>
            <select
              id="profession"
              className="h-9 w-full rounded-md border border-border bg-transparent px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/50"
              {...register("profession")}
            >
              <option value="" disabled className="bg-card text-muted-foreground">
                Selecione
              </option>
              {professionOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  className="bg-card text-foreground"
                >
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
              className="bg-muted border-border text-foreground"
              {...register("councilType")}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="councilNumber" className="text-foreground/90">
            Número do Conselho {!isStudent && "*"}
          </Label>
          <Input
            id="councilNumber"
            type="text"
            placeholder="Ex: 123456"
           
            {...register("councilNumber")}
          />
          {errors.councilNumber && (
            <p className="text-xs text-destructive">
              {errors.councilNumber.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="clinicLogo" className="text-foreground/90">
            Logo da Clínica
          </Label>
          <Input
            id="clinicLogo"
            type="file"
            accept="image/png,image/jpeg"
            className="file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-primary-foreground hover:file:bg-primary/90"
            {...register("clinicLogo")}
          />
        </div>

        {/* Checkbox de aceite dos Termos */}
        <div className="space-y-2">
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-border bg-card text-primary focus:ring-primary focus:ring-offset-background"
              {...register("acceptTerms")}
            />
            <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
              Aceito os{" "}
              <Link
                href="/terms"
                className="text-primary hover:text-primary/80 underline"
                onClick={(e) => {
                  e.stopPropagation();
                  saveFormData();
                }}
              >
                Termos de Uso
              </Link>{" "}
              e a{" "}
              <Link
                href="/privacidade"
                className="text-primary hover:text-primary/80 underline"
                onClick={(e) => {
                  e.stopPropagation();
                  saveFormData();
                }}
              >
                Política de Privacidade
              </Link>
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-xs text-destructive">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando...
            </span>
          ) : (
            "Criar Conta"
          )}
        </Button>
      </form>

      <div className="text-center text-sm text-muted-foreground">
        Já tem uma conta?{" "}
        <Link href="/login" className="text-primary hover:text-primary/80">
          Entrar
        </Link>
      </div>
    </div>
  );
}
