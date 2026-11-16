import type { Metadata } from "next";
import { GeoGuidePage, buildGuideMetadata } from "@/components/seo/GeoGuidePage";

export const dynamic = "force-static";

export const metadata: Metadata = buildGuideMetadata("aderencia");

export default function GuiaAderenciaPage() {
  return <GeoGuidePage guide="aderencia" />;
}
