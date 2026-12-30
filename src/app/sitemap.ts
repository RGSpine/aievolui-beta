import type { MetadataRoute } from "next";
import { PUBLIC_SITEMAP_ROUTES } from "@/lib/seo/public-routes";
import { SITE_URL } from "@/lib/seo/site-config";
import { CASE_STUDIES } from "@/lib/feedback/cases";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const caseRoutes: MetadataRoute.Sitemap = CASE_STUDIES.map((study) => ({
    url: `${SITE_URL}/cases/${study.slug}`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  return [
    ...PUBLIC_SITEMAP_ROUTES.map((route) => ({
      ...route,
      lastModified,
    })),
    ...caseRoutes,
  ];
}
