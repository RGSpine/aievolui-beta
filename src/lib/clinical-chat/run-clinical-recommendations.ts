import {
  dedupeCitations,
  ensureUniqueCitationIds,
  type ClinicalChatCitation,
} from "@/lib/clinical-chat/citations";
import { getClinicalProfileSnapshot } from "@/lib/clinical-chat/clinical-profile-snapshot";
import { generateRecommendationQueries } from "@/lib/clinical-chat/generate-recommendation-queries";
import { getRecentChatSignals } from "@/lib/clinical-chat/recent-chat-signals";
import {
  isClinicalEvidenceSearchAvailable,
  searchClinicalEvidence,
} from "@/lib/clinical-chat/evidence-search";
import {
  RECOMMENDATIONS_MAX_ARTICLES,
  RECOMMENDATIONS_MAX_QUERIES,
} from "@/lib/clinical-chat/constants";
import {
  clearCachedClinicalRecommendations,
  getCachedClinicalRecommendations,
  setCachedClinicalRecommendations,
  type CachedClinicalRecommendations,
  type ClinicalRecommendationItem,
} from "@/lib/clinical-chat/recommendations-cache";

export type { ClinicalRecommendationItem, CachedClinicalRecommendations };

export type RunClinicalRecommendationsResult =
  | { ok: true; data: CachedClinicalRecommendations }
  | {
      ok: false;
      code: "no_signals" | "no_queries" | "evidence_unavailable" | "no_results";
      message: string;
    };

function attachMatchedTopics(
  citations: ClinicalChatCitation[],
  queries: string[],
  profileTags: string[],
): ClinicalRecommendationItem[] {
  return citations.map((citation, index) => {
    const queryIndex = index % Math.max(queries.length, 1);
    const query = queries[queryIndex] ?? "";
    const matchedTopic =
      profileTags.find((tag) => query.toLowerCase().includes(tag.toLowerCase().split(" ")[0] ?? "")) ??
      profileTags[queryIndex] ??
      null;

    return {
      ...citation,
      matchedTopic,
    };
  });
}

export async function runClinicalRecommendations(
  userId: string,
  options?: { refresh?: boolean },
): Promise<RunClinicalRecommendationsResult> {
  if (!options?.refresh) {
    const cached = getCachedClinicalRecommendations(userId);
    if (cached) {
      return { ok: true, data: cached };
    }
  } else {
    clearCachedClinicalRecommendations(userId);
  }

  const [profile, chats] = await Promise.all([
    getClinicalProfileSnapshot(userId),
    getRecentChatSignals(userId),
  ]);

  if (profile.topTags.length === 0 && chats.signals.length === 0) {
    return {
      ok: false,
      code: "no_signals",
      message:
        "Ainda não há conversas nem perfil clínico suficiente. Continue usando a Ester e registrando evoluções.",
    };
  }

  const { searchQueries, rationale } = await generateRecommendationQueries(profile, chats);

  if (searchQueries.length === 0) {
    return {
      ok: false,
      code: "no_queries",
      message: "Não foi possível montar temas de busca a partir do seu histórico.",
    };
  }

  if (!isClinicalEvidenceSearchAvailable()) {
    return {
      ok: false,
      code: "evidence_unavailable",
      message: "Busca de evidência não configurada no servidor.",
    };
  }

  const citations = ensureUniqueCitationIds(
    await searchClinicalEvidence(searchQueries, {
      maxQueries: RECOMMENDATIONS_MAX_QUERIES,
      maxCitations: RECOMMENDATIONS_MAX_ARTICLES,
    }),
  );

  if (citations.length === 0) {
    return {
      ok: false,
      code: "no_results",
      message: "Nenhum artigo relevante encontrado agora. Tente atualizar mais tarde.",
    };
  }

  const profileTags = profile.topTags.map((t) => t.tag);
  const items = attachMatchedTopics(dedupeCitations(citations), searchQueries, profileTags);

  const data = setCachedClinicalRecommendations(userId, {
    items,
    rationale: rationale ?? null,
    generatedAt: new Date().toISOString(),
    profileTags,
    sessionsAnalyzed: chats.sessionsAnalyzed,
  });

  return { ok: true, data };
}
