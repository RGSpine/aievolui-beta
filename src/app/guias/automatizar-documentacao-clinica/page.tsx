import type { Metadata } from "next";
import { GeoGuidePage, buildGuideMetadata } from "@/components/seo/GeoGuidePage";

export const dynamic = "force-static";

export const metadata: Metadata = buildGuideMetadata("clinica");

export default function GuiaDocumentacaoClinicaPage() {
  return <GeoGuidePage guide="clinica" />;
}
