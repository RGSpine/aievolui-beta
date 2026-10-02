import type { Metadata } from "next";
import { MarketplaceReservationPanel } from "@/components/b2c/MarketplaceReservationPanel";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Confirmar reserva · ${SITE_NAME}`,
  description: "Confirme o horário reservado no marketplace.",
};

type Props = {
  searchParams: Promise<{ slot?: string }>;
};

export default async function ReservarPage({ searchParams }: Props) {
  const { slot } = await searchParams;
  const slotId = slot?.trim() ?? "";

  if (!slotId) {
    return (
      <p className="text-sm text-muted-foreground">
        Horário inválido. Volte à busca e escolha um horário.
      </p>
    );
  }

  return <MarketplaceReservationPanel slotId={slotId} />;
}
