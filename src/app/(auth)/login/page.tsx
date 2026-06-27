"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { claimAccessSessionClient } from "@/lib/access-session-client";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const STORAGE_KEY = "ai_evolui_remember_me";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  password: z.string().min(6, "A senha deve ter no mínimo 6 caracteres."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  // Carregar dados salvos do localStorage ao montar o componente
  useEffect(() => {
    try {
      const savedData = localStorage.getItem(STORAGE_KEY);
      if (savedData) {
        const { email, password } = JSON.parse(savedData) as {
          email?: string;
          password?: string;
        };
        setRememberMe(Boolean(email));
        if (email) {
          setValue("email", email);
        }
        if (password) {
          setValue("password", password);
        }
        setShowPassword(false);
      } else {
        setRememberMe(false);
      }
    } catch (error) {
      console.error("Erro ao carregar dados salvos:", error);
      setRememberMe(false);
    }
  }, [setValue]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const p = new URLSearchParams(window.location.search);
    if (p.get("reason") === "blocked") {
      toast.error("Sua conta está bloqueada. Entre em contato com o suporte.");
    }
    if (p.get("reason") === "access_limit") {
      toast.error(
        "Limite de acessos simultâneos atingido para este plano. Encerre a sessão em outro dispositivo e tente novamente.",
        { duration: 9000 },
      );
    }
  }, []);

  const onSubmit = async (data: LoginFormValues) => {
    try {
      const result = await loginAction(data.email, data.password);
      
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível fazer login.");
        return;
      }

      // Salvar ou limpar dados do localStorage conforme a opção "Lembrar-me"
      if (rememberMe) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ email: data.email, password: data.password }),
        );
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }

      toast.success("Login realizado com sucesso!");

      const claimed = await claimAccessSessionClient();
      if (!claimed) {
        toast.error(
          "Esta conta já está em uso em outro dispositivo. Os planos individuais permitem apenas 1 acesso simultâneo.",
          { duration: 9000 },
        );
        try {
          const supabase = createSupabaseBrowserClient();
          await supabase.auth.signOut();
        } catch {
          // ignore
        }
        return;
      }

      let nextPath = "/dashboard";
      if (typeof window !== "undefined") {
        const p = new URLSearchParams(window.location.search);
        const r = p.get("redirect");
        if (r?.startsWith("/") && !r.startsWith("//")) nextPath = r;
      }
      router.push(nextPath);
    } catch (error) {
      console.error("Erro ao fazer login:", error);
      toast.error("Erro inesperado ao fazer login.");
    }
  };

  // Função para alternar "Lembrar-me" e limpar dados se desmarcar
  const handleRememberMeChange = (checked: boolean) => {
    setRememberMe(checked);
    if (!checked) {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-semibold text-slate-900 dark:text-slate-100">
          Bem-vindo de volta
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Acesse sua conta do AI.Evolui
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <Label htmlFor="email" className="text-slate-700 dark:text-slate-300">
            E-mail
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

        <div className="space-y-2">
          <Label htmlFor="password" className="text-slate-700 dark:text-slate-300">
            Senha
          </Label>
          <div className="relative">
            <Input
              id="password"
              placeholder="Digite sua senha"
              autoComplete="current-password"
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
              className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-500 dark:text-white hover:text-blue-600 dark:hover:text-slate-300 transition-colors"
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

        <div className="flex items-center justify-between text-sm">
          {/* Checkbox Lembrar-me */}
          <label className="flex items-center gap-2 cursor-pointer group">
            <div className="relative">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => handleRememberMeChange(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-4 h-4 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-950 peer-checked:bg-blue-600 peer-checked:border-blue-600 transition-colors">
                {rememberMe && (
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </div>
            </div>
            <span className="text-slate-600 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors select-none">
              Lembrar meu e-mail e senha
            </span>
          </label>

          <Link href="/forgot-password" className="text-blue-500 hover:text-blue-400">
            Esqueci minha senha
          </Link>
        </div>

        <Button
          type="submit"
          className="w-full bg-blue-600 text-white hover:bg-blue-700"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Entrando...
            </span>
          ) : (
            "Entrar"
          )}
        </Button>
      </form>

      <div className="text-center text-sm text-slate-600 dark:text-slate-400">
        Não tem conta?{" "}
        <Link href="/register" className="text-blue-500 hover:text-blue-400">
          Crie agora
        </Link>
      </div>
    </div>
  );
}
