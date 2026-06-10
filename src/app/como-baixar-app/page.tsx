import Link from "next/link";
import { Button } from "@/components/ui/button";
import { InstallTutorialCard } from "@/components/install-app/InstallTutorialCard";
import { INSTALL_TUTORIALS } from "@/lib/app-install-tutorials";

export default function ComoBaixarAppPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/80 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            ← Voltar ao início
          </Link>
          <Link href="/register">
            <Button className="bg-blue-600 font-semibold text-white hover:bg-blue-700">
              Criar conta grátis
            </Button>
          </Link>
        </div>
      </header>

      <div className="container mx-auto max-w-5xl px-4 py-10">
        <div className="mb-10 text-center">
          <h1 className="mb-2 text-3xl font-bold text-slate-900 dark:text-slate-100">
            Como baixar o app
          </h1>
          <p className="mx-auto max-w-2xl text-slate-600 dark:text-slate-400">
            Escolha seu dispositivo e assista ao tutorial. O AI.Evolui funciona no navegador e pode ser
            instalado como aplicativo (PWA) no celular ou no computador.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {INSTALL_TUTORIALS.map((tutorial) => (
            <InstallTutorialCard key={tutorial.id} tutorial={tutorial} />
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Dúvidas?{" "}
          <Link href="/register" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
            Cadastre-se
          </Link>{" "}
          ou{" "}
          <Link href="/login" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
            faça login
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
