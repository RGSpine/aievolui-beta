"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { signupAction } from "@/app/actions/auth";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { professionOptions } from "@/lib/profession-options";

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
    couponCode: z.string().optional().or(z.literal("")),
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
  const router = useRouter();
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
  const isStudent = profession === "Estudante";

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
      couponCode: currentData.couponCode || "",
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
      const formData = new FormData();
      formData.append("fullName", data.fullName);
      formData.append("email", data.email);
      formData.append("phone", data.phone ?? "");
      formData.append("password", data.password);
      formData.append("profession", data.profession);
      formData.append("councilType", data.councilType);
      formData.append("councilNumber", data.councilNumber ?? "");
      formData.append("officeAddress", data.officeAddress ?? "");
      const normalizedCoupon = (data.couponCode ?? "").trim().toUpperCase();
      formData.append("couponCode", normalizedCoupon);

      const logoFile = data.clinicLogo?.[0];
      if (logoFile) {
        formData.append("clinicLogo", logoFile);
      }

      const result = await signupAction(formData);
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível criar sua conta.");
        return;
      }

      // Login no cliente para garantir sessão em cookies (servidor lê cookies)
      const supabase = createSupabaseBrowserClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: data.password,
      });
      if (signInErr) {
        console.warn("[register] Login após cadastro:", signInErr.message);
      }

      clearFormData();
      toast.success("Cadastro realizado! Escolha seu plano abaixo e comece!!");
      const target = normalizedCoupon
        ? `/dashboard/planos?from=signup&coupon=${encodeURIComponent(normalizedCoupon)}`
        : "/dashboard/planos?from=signup";
      router.push(target);
    } catch (error) {
      console.error("Erro ao cadastrar:", error);
      toast.error("Erro inesperado ao cadastrar.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Link
        href="/"
        className="flex items-center gap-2 text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </Link>
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Criar conta</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Complete seus dados para acessar o AI.Evolui
        </p>
        <p className="text-xs text-slate-500 mt-2">
          Os dados profissionais aqui preenchidos serão automaticamente inseridos em cada evolução gerada, agilizando seu trabalho.
        </p>
      </div>

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName" className="text-slate-700 dark:text-slate-300">
              Nome Completo *
            </Label>
            <Input
              id="fullName"
              type="text"
              placeholder="Digite seu nome completo"
              className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
              {...register("fullName")}
            />
            {errors.fullName && (
              <p className="text-xs text-rose-400">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-slate-700 dark:text-slate-300">
              E-mail *
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="voce@email.com"
              className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-rose-400">{errors.email.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="phone" className="text-slate-700 dark:text-slate-300">
              Celular (Opcional)
            </Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="(11) 99999-9999"
              className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
              {...register("phone", {
                onChange: (event) => {
                  event.target.value = formatPhone(event.target.value);
                },
              })}
            />
            {errors.phone && (
              <p className="text-xs text-rose-400">{errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-slate-700 dark:text-slate-300">
              Senha *
            </Label>
            <div className="relative">
              <Input
                id="password"
                placeholder="Crie uma senha segura"
                autoComplete="new-password"
                className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500 pr-10"
                {...register("password")}
                type={showPassword ? "text" : "password"}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-white hover:text-slate-800 dark:hover:text-slate-300 transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-rose-400">{errors.password.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="confirmPassword" className="text-slate-700 dark:text-slate-300">
              Confirmar Senha *
            </Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                placeholder="Repita sua senha"
                autoComplete="new-password"
                className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500 pr-10"
                {...register("confirmPassword")}
                type={showConfirmPassword ? "text" : "password"}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showConfirmPassword ? "Ocultar confirmação de senha" : "Mostrar confirmação de senha"}
                aria-pressed={showConfirmPassword}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-white hover:text-slate-800 dark:hover:text-slate-300 transition-colors"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs text-rose-400">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="officeAddress" className="text-slate-700 dark:text-slate-300">
              Local de Atendimento (Opcional)
            </Label>
            <Input
              id="officeAddress"
              type="text"
              placeholder="Endereço do consultório/clínica"
              className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
              {...register("officeAddress")}
            />
            {errors.officeAddress && (
              <p className="text-xs text-rose-400">
                {errors.officeAddress.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="profession" className="text-slate-700 dark:text-slate-300">
              Profissão
            </Label>
            <select
              id="profession"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-400"
              {...register("profession")}
            >
              <option value="" disabled className="bg-white text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                Selecione
              </option>
              {professionOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  className="bg-white text-slate-900 dark:bg-slate-950 dark:text-white"
                >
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
              className="bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              {...register("councilType")}
            />
          </div>
        </div>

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
            <p className="text-xs text-rose-400">
              {errors.councilNumber.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="clinicLogo" className="text-slate-700 dark:text-slate-300">
            Logo da Clínica
          </Label>
          <Input
            id="clinicLogo"
            type="file"
            accept="image/png,image/jpeg"
            className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 file:mr-4 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:text-white hover:file:bg-blue-700"
            {...register("clinicLogo")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="couponCode" className="text-slate-700 dark:text-slate-300">
            Cupom (Opcional)
          </Label>
          <Input
            id="couponCode"
            type="text"
            placeholder="Ex: BEMVINDO20"
            className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500 uppercase"
            {...register("couponCode", {
              onChange: (event) => {
                event.target.value = event.target.value.toUpperCase();
              },
            })}
          />
        </div>

        {/* Checkbox de aceite dos Termos */}
        <div className="space-y-2">
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-50 dark:focus:ring-offset-slate-950"
              {...register("acceptTerms")}
            />
            <span className="text-sm text-slate-600 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">
              Aceito os{" "}
              <Link
                href="/terms"
                className="text-blue-500 hover:text-blue-400 underline"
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
                className="text-blue-500 hover:text-blue-400 underline"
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
            <p className="text-xs text-rose-400">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full bg-blue-600 text-white hover:bg-blue-700"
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

      <div className="text-center text-sm text-slate-600 dark:text-slate-400">
        Já tem uma conta?{" "}
        <Link href="/login" className="text-blue-500 hover:text-blue-400">
          Entrar
        </Link>
      </div>
    </div>
  );
}
