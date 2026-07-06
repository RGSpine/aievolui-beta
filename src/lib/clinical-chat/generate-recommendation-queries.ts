import { z } from "zod";
import { getGeminiFastModel, generateContentSafe } from "@/lib/gemini";
import type { ClinicalProfileSnapshot } from "@/lib/clinical-chat/clinical-profile-snapshot";
import type { RecentChatSignalsSnapshot } from "@/lib/clinical-chat/recent-chat-signals";
import { RECOMMENDATIONS_MAX_QUERIES } from "@/lib/clinical-chat/constants";

const outputSchema = z.object({
  searchQueries: z.array(z.string().min(8).max(200)).max(RECOMMENDATIONS_MAX_QUERIES),
  rationale: z.string().max(500).optional(),
});

export type GenerateRecommendationQueriesResult = z.infer<typeof outputSchema>;

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function buildProfileBlock(profile: ClinicalProfileSnapshot): string {
  if (profile.topTags.length === 0) {
    return "(Sem perfil clínico agregado ainda — use só os temas das conversas recentes.)";
  }
  return profile.topTags
    .map((t) => `- ${t.tag} (${t.count} atendimentos)`)
    .join("\n");
}

function buildChatBlock(chats: RecentChatSignalsSnapshot): string {
  if (chats.signals.length === 0) {
    return "(Sem conversas recentes na Ester.)";
  }
  return chats.signals
    .map((s, i) => `${i + 1}. ${s.snippet}`)
    .join("\n");
}

/**
 * Gera queries acadêmicas em inglês a partir do perfil clínico + últimas conversas.
 */
export async function generateRecommendationQueries(
  profile: ClinicalProfileSnapshot,
  chats: RecentChatSignalsSnapshot,
): Promise<GenerateRecommendationQueriesResult> {
  const hasProfile = profile.topTags.length > 0;
  const hasChats = chats.signals.length > 0;

  if (!hasProfile && !hasChats) {
    return { searchQueries: [] };
  }

  const systemInstruction = `Você sugere buscas de literatura médica recente para um profissional de saúde.
Regras:
1. Combine o perfil clínico (diagnósticos/áreas mais atendidas) com temas das conversas recentes na Ester.
2. Priorize diretrizes, revisões e ensaios dos últimos anos quando fizer sentido.
3. searchQueries: em INGLÊS acadêmico, SEM nomes próprios, CPF, telefone ou qualquer dado identificável.
4. Máximo ${RECOMMENDATIONS_MAX_QUERIES} queries distintas e específicas.
5. Evite queries genéricas ("clinical medicine review").
6. Responda APENAS JSON: {"searchQueries":string[],"rationale":string}`;

  const userBlock = `Perfil clínico (tags mais frequentes):
${buildProfileBlock(profile)}

Perguntas recentes na Ester (anonimizadas):
${buildChatBlock(chats)}`;

  const model = getGeminiFastModel({
    systemInstruction,
    generationConfig: { temperature: 0.2 },
  });

  const result = await generateContentSafe(model, userBlock, 30_000, 1);
  const raw = result.response.text();

  let json: unknown;
  try {
    json = JSON.parse(stripJsonFences(typeof raw === "string" ? raw : ""));
  } catch {
    return { searchQueries: [] };
  }

  const parsed = outputSchema.safeParse(json);
  if (!parsed.success) {
    return { searchQueries: [] };
  }

  const searchQueries = parsed.data.searchQueries
    .map((q) => q.trim())
    .filter((q) => q.length >= 8)
    .slice(0, RECOMMENDATIONS_MAX_QUERIES);

  return {
    searchQueries,
    rationale: parsed.data.rationale,
  };
}
