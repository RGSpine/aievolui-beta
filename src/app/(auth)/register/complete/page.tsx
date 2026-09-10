"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BackNavLink } from "@/components/navigation/BackNav";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  completeGoogleSignupAction,
  getAuthPrefillAction,
  getAuthProfileStatusAction,
  logoutAction,
} from "@/app/actions/auth";
import { professionOptions } from "@/lib/profession-options";
import { claimAccessSessionClient } from "@/lib/access-session-client";
import { OpenInSafariBanner } from "@/components/auth/OpenInSafariBanner";
import {
  hardNavigate,
  waitForAuthSession,
} from "@/lib/auth/ensure-session-client";

const completeSchema = z
  .object({
    fullName: z.string().min(2, "Informe seu nome completo."),
    email: z.string().email(),
    phone: z.string().optional().or(z.literal("")),
    profession: z.string().min(1, "Selecione sua profissão."),
    councilType: z.string().min(1, "Conselho obrigatório."),
    councilNumber: z.string().optional().or(z.literal("")),
    officeAddress: z.string().optional().or(z.literal("")),
    clinicLogo: z.any().optional(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Você deve aceitar os Termos de Uso e a Política de Privacidade para continuar.",
    }),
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

type CompleteFormValues = z.infer<typeof completeSchema>;

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const ddd = digits.slice(0, 2);
  const prefix = digits.slice(2, 7);
  const suffix = digits.slice(7, 11);

  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${ddd}) ${prefix}`.trim();
  return `(${ddd}) ${prefix}-${suffix}`;
};

export default function RegisterCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      }
    >
      <RegisterCompleteContent />
    </Suspense>
  );
}

function RegisterCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [checkingSession, setCheckingSession] = useState(true);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CompleteFormValues>({
    resolver: zodResolver(completeSchema),
    defaultValues: {
      profession: "",
      councilType: "",
      acceptTerms: false,
    },
  });

  const profession = watch("profession");
  const isStudent = profession === "Estudante";
  const fromSignup = searchParams.get("from") === "signup";

  useEffect(() => {
    const boot = async () => {
      const status = await getAuthProfileStatusAction();
      if (!status.authenticated) {
        router.replace("/login?redirect=/register/complete");
        return;
      }
      if (status.profileComplete) {
        router.replace("/dashboard");
        return;
      }

      const prefill = await getAuthPrefillAction();
      if (prefill.name) setValue("fullName", prefill.name);
      if (prefill.email) setValue("email", prefill.email);
      setCheckingSession(false);
    };
    void boot();
  }, [router, setValue]);

  useEffect(() => {
    const selected = professionOptions.find((item) => item.value === profession);
    setValue("councilType", selected?.council ?? "");
  }, [profession, setValue]);

  const onSubmit = async (data: CompleteFormValues) => {
    try {
      const formData = new FormData();
      formData.append("fullName", data.fullName);
      formData.append("profession", data.profession);
      formData.append("councilType", data.councilType);
      formData.append("councilNumber", data.councilNumber ?? "");
      formData.append("phone", data.phone ?? "");
      formData.append("officeAddress", data.officeAddress ?? "");

      const logoFile = data.clinicLogo?.[0];
      if (logoFile) {
        formData.append("clinicLogo", logoFile);
      }

      const result = await completeGoogleSignupAction(formData);
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível completar o cadastro.");
        return;
      }

      // Em fluxo de escolha de plano (PENDING), a sessão de dispositivo é opcional —
      // não bloquear o redirect para /planos (evita ficar preso se o claim falhar/atrasar).
      const nextRaw = searchParams.get("next");
      const next =
        nextRaw?.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : null;
      const goingToPlanos =
        fromSignup || !next || next.startsWith("/dashboard/planos");

      if (!goingToPlanos) {
        const claimed = await claimAccessSessionClient();
        if (!claimed.ok) {
          if (claimed.errorCode === "CHECKOUT_REQUIRED") {
            hardNavigate(claimed.redirectTo ?? "/dashboard/planos?from=signup");
            return;
          }
          toast.error(
            claimed.error ??
              "Limite de acessos simultâneos atingido. Encerre a sessão em outro dispositivo e tente novamente.",
            { duration: 9000 },
          );
          try {
            await logoutAction();
          } catch {
            // ignore
          }
          return;
        }
      } else {
        void claimAccessSessionClient();
      }

      toast.success("Dados salvos! Escolha seu plano para concluir o cadastro.");

      // Cadastro → planos (+ cupom) → Stripe → Login
      if (goingToPlanos) {
        const sessionOk = await waitForAuthSession();
        if (!sessionOk) {
          toast.error(
            "Cadastro concluído, mas a sessão não fixou. Abra o Safari e faça login para escolher o plano.",
            { duration: 12000 },
          );
          hardNavigate("/login?reason=session_expired");
          return;
        }
        hardNavigate("/dashboard/planos?from=signup");
        return;
      }

      router.replace(next);
    } catch (error) {
      console.error("Erro ao completar cadastro:", error);
      toast.error("Erro inesperado ao completar cadastro.");
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Carregando seus dados do Google...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <BackNavLink href="/login" />

      <OpenInSafariBanner />

      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold text-foreground">Complete seu cadastro</h1>
        <p className="text-sm text-muted-foreground">
          Seu nome e e-mail vieram da conta Google. Informe os dados profissionais abaixo —
          eles entram automaticamente em cada evolução gerada.
        </p>
      </div>

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName">Nome Completo *</Label>
            <Input id="fullName" readOnly className="bg-muted" {...register("fullName")} />
            {errors.fullName && (
              <p className="text-xs text-destructive">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">E-mail *</Label>
            <Input id="email" type="email" readOnly className="bg-muted" {...register("email")} />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="phone">Celular (Opcional)</Label>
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
          </div>

          <div className="space-y-2">
            <Label htmlFor="officeAddress">Local de Atendimento (Opcional)</Label>
            <Input
              id="officeAddress"
              placeholder="Endereço do consultório/clínica"
              {...register("officeAddress")}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="profession">Profissão *</Label>
            <select
              id="profession"
              className="h-9 w-full rounded-md border border-border bg-transparent px-3 py-2 text-foreground focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/50"
              {...register("profession")}
            >
              <option value="" disabled>
                Selecione
              </option>
              {professionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.profession && (
              <p className="text-xs text-destructive">{errors.profession.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="councilType">Conselho</Label>
            <Input
              id="councilType"
              readOnly
              className="bg-muted"
              {...register("councilType")}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="councilNumber">Número do Conselho {!isStudent && "*"}</Label>
          <Input id="councilNumber" placeholder="Ex: 123456" {...register("councilNumber")} />
          {errors.councilNumber && (
            <p className="text-xs text-destructive">{errors.councilNumber.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="clinicLogo">Logo da Clínica</Label>
          <Input
            id="clinicLogo"
            type="file"
            accept="image/png,image/jpeg"
            className="file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-primary-foreground hover:file:bg-primary/90"
            {...register("clinicLogo")}
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-border bg-card text-primary focus:ring-primary"
              {...register("acceptTerms")}
            />
            <span className="text-sm text-muted-foreground group-hover:text-foreground">
              Aceito os{" "}
              <Link href="/terms" className="text-primary underline">
                Termos de Uso
              </Link>{" "}
              e a{" "}
              <Link href="/privacidade" className="text-primary underline">
                Política de Privacidade
              </Link>
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-xs text-destructive">{errors.acceptTerms.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Salvando...
            </span>
          ) : (
            "Concluir cadastro"
          )}
        </Button>
      </form>
    </div>
  );
}
