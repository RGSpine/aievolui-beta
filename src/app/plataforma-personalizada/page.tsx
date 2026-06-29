import Link from "next/link";
import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";

export default function PublicPlatformCustomizationPage() {
  return (
    <div className="min-h-screen bg-background text-foreground ">
      <header className="border-b border-border bg-card/80 px-4 py-4 backdrop-blur dark:bg-card/80">
        <div className="container mx-auto flex max-w-2xl items-center justify-between gap-4">
          <Link
            href="/planos"
            className="text-sm font-medium text-muted-foreground hover:text-foreground dark:text-muted-foreground hover:text-foreground"
          >
            ← Voltar aos planos
          </Link>
          <Link
            href="/login"
            className="text-sm font-medium text-primary hover:underline dark:text-primary"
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
