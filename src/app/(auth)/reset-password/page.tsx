"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, CheckCircle, AlertCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const resetSchema = z
  .object({
    password: z.string().min(6, "A senha deve ter no mínimo 6 caracteres."),
    confirmPassword: z.string().min(6, "Confirme sua senha."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  });

type ResetFormValues = z.infer<typeof resetSchema>;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isValidToken, setIsValidToken] = useState<boolean | null>(null);
  const [isCheckingToken, setIsCheckingToken] = useState(true);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
  });

  // Verificar se há um token válido na URL
  useEffect(() => {
    const checkSession = async () => {
      try {
        const supabase = createSupabaseBrowserClient();
        
        // Supabase automaticamente lê o token do hash da URL
        const { data, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error("Erro ao verificar sessão:", error);
          setIsValidToken(false);
          setIsCheckingToken(false);
          return;
        }

        // Se tiver uma sessão ativa (do token de reset), é válido
        if (data.session) {
          setIsValidToken(true);
        } else {
          // Tenta verificar se há hash na URL (para casos de primeiro acesso)
          const hash = window.location.hash;
          if (hash && (hash.includes('access_token') || hash.includes('type=recovery'))) {
            // Aguarda o Supabase processar o hash
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
            if (sessionError || !sessionData.session) {
              // Tenta extrair e configurar a sessão do hash
              const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(hash);
              if (exchangeError) {
                console.error("Erro ao processar token:", exchangeError);
                setIsValidToken(false);
              } else {
                setIsValidToken(true);
              }
            } else {
              setIsValidToken(true);
            }
          } else {
            setIsValidToken(false);
          }
        }
      } catch (error) {
        console.error("Erro ao verificar token:", error);
        setIsValidToken(false);
      } finally {
        setIsCheckingToken(false);
      }
    };

    checkSession();
  }, []);

  const onSubmit = async (data: ResetFormValues) => {
    try {
      const supabase = createSupabaseBrowserClient();

      const { error } = await supabase.auth.updateUser({
        password: data.password,
      });

      if (error) {
        console.error("Erro ao atualizar senha:", error);
        
        if (error.message.includes("same as the old password")) {
          toast.error("A nova senha deve ser diferente da senha atual.");
          return;
        }
        
        toast.error(error.message || "Erro ao atualizar senha.");
        return;
      }

      setIsSuccess(true);
      toast.success("Senha atualizada com sucesso!");

      // Redirecionar para login após 3 segundos
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    } catch (error) {
      console.error("Erro ao redefinir senha:", error);
      toast.error("Erro inesperado. Tente novamente.");
    }
  };

  // Loading state
  if (isCheckingToken) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
          <p className="text-slate-600 dark:text-slate-400">Verificando link de recuperação...</p>
        </div>
      </div>
    );
  }

  // Token inválido ou expirado
  if (isValidToken === false) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="space-y-4 text-center">
          <AlertCircle className="h-16 w-16 text-red-500 mx-auto" />
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Link inválido ou expirado
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            O link de recuperação de senha é inválido ou já expirou. 
            Solicite um novo link de recuperação.
          </p>
        </div>

        <div className="space-y-3">
          <Link href="/forgot-password">
            <Button className="w-full bg-blue-600 text-white hover:bg-blue-700">
              Solicitar novo link
            </Button>
          </Link>
          <div className="text-center text-sm text-slate-600 dark:text-slate-400">
            <Link href="/login" className="text-blue-500 hover:text-blue-400">
              Voltar para o Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Sucesso
  if (isSuccess) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="space-y-4 text-center">
          <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Senha atualizada!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sua senha foi redefinida com sucesso. Você será redirecionado para o login em instantes...
          </p>
        </div>

        <div className="text-center text-sm text-slate-600 dark:text-slate-400">
          <Link href="/login" className="text-blue-500 hover:text-blue-400">
            Ir para o Login agora
          </Link>
        </div>
      </div>
    );
  }

  // Formulário de redefinição
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Redefinir senha
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Digite sua nova senha abaixo
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <Label htmlFor="password" className="text-slate-300">
            Nova Senha
          </Label>
          <div className="relative">
            <Input
              id="password"
              placeholder="Digite sua nova senha"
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

        <div className="space-y-2">
          <Label htmlFor="confirmPassword" className="text-slate-300">
            Confirmar Nova Senha
          </Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              placeholder="Repita sua nova senha"
              autoComplete="new-password"
              className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500 pr-10"
              {...register("confirmPassword")}
              type={showConfirmPassword ? "text" : "password"}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label={
                showConfirmPassword
                  ? "Ocultar confirmação de senha"
                  : "Mostrar confirmação de senha"
              }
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

        <Button
          type="submit"
          className="w-full bg-blue-600 text-white hover:bg-blue-700"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Atualizando...
            </span>
          ) : (
            "Redefinir Senha"
          )}
        </Button>
      </form>

      <div className="text-center text-sm text-slate-600 dark:text-slate-400">
        <Link href="/login" className="text-blue-500 hover:text-blue-400">
          Voltar para o Login
        </Link>
      </div>
    </div>
  );
}
