import { PlatformCustomizationForm } from "@/components/platform-customization/PlatformCustomizationForm";
import { PlatformCustomizationScene } from "@/components/platform-customization/PlatformCustomizationScene";

export default function DashboardPlatformCustomizationPage() {
  return (
    <PlatformCustomizationScene
      className="min-h-[calc(100dvh-3.5rem)] lg:min-h-[calc(100dvh-4rem)]"
      contentClassName="items-center justify-center"
    >
      <div className="mx-auto w-full max-w-2xl">
        <PlatformCustomizationForm
          source="dashboard"
          backHref="/dashboard/planos"
          backLabel="Voltar aos planos"
        />
      </div>
    </PlatformCustomizationScene>
  );
}
