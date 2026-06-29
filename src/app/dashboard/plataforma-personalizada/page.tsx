import Link from "next/link";
import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";

export default function DashboardPlatformCustomizationPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-8 text-foreground ">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/dashboard/planos"
          className="mb-6 inline-block text-sm font-medium text-muted-foreground hover:text-foreground dark:text-muted-foreground hover:text-foreground"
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
