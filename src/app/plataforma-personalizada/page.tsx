import Link from "next/link";
import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";
import { PlatformCustomizationScene } from "@/components/platform-customization/PlatformCustomizationScene";
import { platformCustomizationGlassHeaderClass } from "@/components/platform-customization/platform-customization-scenes";

export default function PublicPlatformCustomizationPage() {
  return (
    <PlatformCustomizationScene
      className="min-h-screen"
      contentClassName="items-center justify-center pb-10"
      header={
        <header
          className={`border-b px-4 py-4 safe-area-pt ${platformCustomizationGlassHeaderClass}`}
        >
          <div className="container mx-auto flex max-w-2xl justify-end">
            <Link
              href="/login"
              className="text-sm font-semibold text-primary drop-shadow-sm hover:underline"
            >
              Fazer login
            </Link>
          </div>
        </header>
      }
    >
      <div className="mx-auto w-full max-w-2xl">
        <PlatformCustomizationForm
          source="public"
          backHref="/planos"
          backLabel="Voltar aos planos"
        />
      </div>
    </PlatformCustomizationScene>
  );
}
