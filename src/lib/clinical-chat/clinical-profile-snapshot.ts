import { prisma } from "@/lib/prisma";
import { normalizeToUmbrella } from "@/lib/clinical-taxonomy";

export type ClinicalProfileTag = {
  tag: string;
  count: number;
};

export type ClinicalProfileSnapshot = {
  topTags: ClinicalProfileTag[];
  totalTags: number;
  mostFrequentTag: string | null;
};

/** Perfil clínico (top tags guarda-chuva) — mesma lógica de Estatísticas → Perfil Clínico. */
export async function getClinicalProfileSnapshot(
  userId: string,
): Promise<ClinicalProfileSnapshot> {
  const evolutions = await prisma.evolution.findMany({
    where: { patient: { userId } },
    select: { tags: true },
  });

  const allTags: string[] = [];
  for (const evolution of evolutions) {
    if (!evolution.tags || !Array.isArray(evolution.tags)) continue;
    for (const tag of evolution.tags) {
      const normalized = normalizeToUmbrella(tag);
      if (normalized && normalized.length >= 3) {
        allTags.push(normalized);
      }
    }
  }

  if (allTags.length === 0) {
    return { topTags: [], totalTags: 0, mostFrequentTag: null };
  }

  const tagFrequency: Record<string, number> = {};
  const tagDisplay: Record<string, string> = {};

  for (const tag of allTags) {
    const lowerTag = tag.toLowerCase();
    tagFrequency[lowerTag] = (tagFrequency[lowerTag] ?? 0) + 1;
    tagDisplay[lowerTag] = tag;
  }

  const topTags = Object.entries(tagFrequency)
    .map(([lowerTag, count]) => ({ tag: tagDisplay[lowerTag]!, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    topTags,
    totalTags: allTags.length,
    mostFrequentTag: topTags[0]?.tag ?? null,
  };
}
