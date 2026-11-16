import type { Metadata } from "next";
import { GeoGuidePage, buildGuideMetadata } from "@/components/seo/GeoGuidePage";

export const dynamic = "force-static";

export const metadata: Metadata = buildGuideMetadata("profissionais");

export default function GuiaEncontrarProfissionalPage() {
  return <GeoGuidePage guide="profissionais" />;
}
