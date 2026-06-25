import Link from "next/link";
import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";

export default function DashboardPlatformCustomizationPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/dashboard/planos"
          className="mb-6 inline-block text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          ← Voltar aos planos
        </Link>
        <PlatformCustomizationForm
          source="dashboard"
          backHref="/dashboard/planos"
          backLabel="Voltar aos planos"
        />
      </div>
    </div>
  );
}
