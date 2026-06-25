import Link from "next/link";
import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";

export default function PublicPlatformCustomizationPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/80 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="container mx-auto flex max-w-2xl items-center justify-between gap-4">
          <Link
            href="/planos"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            ← Voltar aos planos
          </Link>
          <Link
            href="/login"
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Fazer login
          </Link>
        </div>
      </header>

      <div className="container mx-auto max-w-2xl px-4 py-8">
        <PlatformCustomizationForm
          source="public"
          backHref="/planos"
          backLabel="Voltar aos planos"
        />
      </div>
    </div>
  );
}
