import type { Metadata } from "next";
import { GeoGuidePage, buildGuideMetadata } from "@/components/seo/GeoGuidePage";

export const dynamic = "force-static";

export const metadata: Metadata = buildGuideMetadata("canais");

export default function GuiaAssistenteDeSaudePage() {
  return <GeoGuidePage guide="canais" />;
}
