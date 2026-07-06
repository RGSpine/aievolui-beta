import type { ClinicalChatCitation } from "@/lib/clinical-chat/citations";
import { RECOMMENDATIONS_CACHE_TTL_MS } from "@/lib/clinical-chat/constants";

export type ClinicalRecommendationItem = ClinicalChatCitation & {
  matchedTopic?: string | null;
};

export type CachedClinicalRecommendations = {
  items: ClinicalRecommendationItem[];
  rationale: string | null;
  generatedAt: string;
  fromCache: boolean;
  profileTags: string[];
  sessionsAnalyzed: number;
};

type CacheEntry = {
  payload: CachedClinicalRecommendations;
  expiresAt: number;
};

const store = new Map<string, CacheEntry>();

export function getCachedClinicalRecommendations(
  userId: string,
): CachedClinicalRecommendations | null {
  const entry = store.get(userId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(userId);
    return null;
  }
  return { ...entry.payload, fromCache: true };
}

export function setCachedClinicalRecommendations(
  userId: string,
  payload: Omit<CachedClinicalRecommendations, "fromCache">,
): CachedClinicalRecommendations {
  const cached: CachedClinicalRecommendations = { ...payload, fromCache: false };
  store.set(userId, {
    payload: cached,
    expiresAt: Date.now() + RECOMMENDATIONS_CACHE_TTL_MS,
  });
  return cached;
}

export function clearCachedClinicalRecommendations(userId: string): void {
  store.delete(userId);
}
