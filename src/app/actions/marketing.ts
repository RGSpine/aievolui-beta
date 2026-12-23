"use server";

/**
 * Server Actions do Diretor de Marketing (Instagram).
 *
 * Regras (security-gold-standard):
 * - Toda action exige admin (`getCurrentAdmin`), igual ao CRM.
 * - Entrada via Zod antes de tocar o banco.
 * - Texto longo passa por `sanitizeText` antes de persistir.
 * - Nenhuma action publica: a Graph API só entra na fase seguinte, atrás de
 *   `isInstagramPublishEnabled()`.
 */

import { z } from "zod";
import {
  MarketingApprovalChannel,
  MarketingPostFormat,
  MarketingPostObjective,
  MarketingPostStatus,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { getCurrentAdmin } from "@/app/actions/admin";
import { collectPautaSnapshot, describeSignal } from "@/lib/marketing/pauta";
import { validateDraft } from "@/lib/marketing/draft-validation";
import {
  diagnoseInstagramConnection,
  type DiagnosticResult,
} from "@/lib/marketing/instagram/diagnose";
import {
  CTA_BY_OBJECTIVE,
  type EditorialSlot,
  type MarketingFormatKey,
  type MarketingObjectiveKey,
} from "@/lib/marketing/types";

async function requireAdmin() {
  const admin = await getCurrentAdmin();
  if (!admin.success || !admin.isAdmin) {
    throw new Error("Acesso negado.");
  }
  /** E-mail do admin autenticado (auditoria de aprovação). */
  return { email: admin.user?.email ?? null };
}

function isMissingTableError(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  return code === "P2021" || code === "P2022";
}

const SCHEMA_HINT =
  "Tabelas de marketing ainda não existem no banco. Rode `npm run db:migrate:deploy` (migração 20261125020000_marketing_instagram).";

// ─────────────────────────────────────────────────────────────────────────────
// Leitura
// ─────────────────────────────────────────────────────────────────────────────

export interface MarketingPostListItem {
  id: string;
  title: string;
  topic: string | null;
  format: MarketingPostFormat;
  objective: MarketingPostObjective;
  status: MarketingPostStatus;
  captionPreview: string | null;
  scheduledAt: Date | null;
  createdAt: Date;
  assetCount: number;
  lastError: string | null;
}

export interface PautaView {
  capturedAt: Date;
  signals: Array<{ kind: string; label: string }>;
  suggestedSlots: EditorialSlot[];
}

export async function getPautaView(): Promise<
  { success: true; data: PautaView } | { success: false; error: string }
> {
  try {
    await requireAdmin();
    const snapshot = await collectPautaSnapshot();
    return {
      success: true,
      data: {
        capturedAt: snapshot.capturedAt,
        signals: snapshot.signals.map((s) => ({
          kind: s.kind,
          label: describeSignal(s),
        })),
        suggestedSlots: buildSuggestedSlots(snapshot.signals),
      },
    };
  } catch (error) {
    console.error("[marketing.getPautaView]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao carregar pauta.",
    };
  }
}

/**
 * Calendário sugerido: 4 posts/semana, alternando objetivo conforme o mix.
 *
 * Determinístico de propósito — o LLM escreve, mas a **agenda** é previsível.
 */
function buildSuggestedSlots(
  signals: Awaited<ReturnType<typeof collectPautaSnapshot>>["signals"],
): EditorialSlot[] {
  const next = new Date();
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + 1);

  const hasPartners = signals.some((s) => s.kind === "PARTNERS_NOT_PAYING");
  const hasB2C = signals.some((s) => s.kind === "B2C_ADOPTION");

  // Segunda/terça/quinta/sexta — dias de maior engajamento B2C no Brasil.
  const offsets = [0, 1, 3, 4];
  const plan: Array<{ objective: MarketingObjectiveKey; format: MarketingFormatKey; topic: string; rationale: string }> = [
    {
      objective: "CONVERSION_B2C",
      format: "CAROUSEL",
      topic: "A memória da consulta (carrossel 6 slides)",
      rationale: hasB2C
        ? "Sinal: pacientes B2C ativos — repete o formato que já performou."
        : "Formato de topo com melhor retenção no perfil.",
    },
    {
      objective: "AWARENESS",
      format: "SINGLE_IMAGE",
      topic: "Uma pergunta que o paciente esquece de fazer",
      rationale: "Topo de funil: salvamentos e compartilhamentos.",
    },
    {
      objective: "CONVERSION_PRO",
      format: "REEL",
      topic: "Como o parceiro mostra valor ao paciente no mesmo dia",
      rationale: hasPartners
        ? "Sinal: parceiros ainda sem plano pago — pauta de conversão direta."
        : "Fundo de funil para profissionais.",
    },
    {
      objective: "CONSIDERATION",
      format: "SINGLE_IMAGE",
      topic: "O que o profissional entrega depois da consulta",
      rationale: "Prova social e autoridade para quem já segue o perfil.",
    },
  ];

  return plan.map((item, index) => {
    const plannedFor = new Date(next);
    plannedFor.setUTCDate(plannedFor.getUTCDate() + offsets[index]);
    return { plannedFor, ...item };
  });
}

export async function listMarketingPosts(): Promise<
  { success: true; data: MarketingPostListItem[]; schemaMissing?: boolean }
  | { success: false; error: string }
> {
  try {
    await requireAdmin();
    const rows = await prisma.marketingPost.findMany({
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        title: true,
        topic: true,
        format: true,
        objective: true,
        status: true,
        caption: true,
        scheduledAt: true,
        createdAt: true,
        lastError: true,
        _count: { select: { assets: true } },
      },
    });
    return {
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        topic: row.topic,
        format: row.format,
        objective: row.objective,
        status: row.status,
        captionPreview: row.caption ? row.caption.slice(0, 180) : null,
        scheduledAt: row.scheduledAt,
        createdAt: row.createdAt,
        assetCount: row._count.assets,
        lastError: row.lastError,
      })),
    };
  } catch (error) {
    if (isMissingTableError(error)) {
      return { success: true, data: [], schemaMissing: true };
    }
    console.error("[marketing.listMarketingPosts]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao listar posts.",
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Escrita
// ─────────────────────────────────────────────────────────────────────────────

const objectiveEnum = z.enum([
  "AWARENESS",
  "CONSIDERATION",
  "CONVERSION_B2C",
  "CONVERSION_PRO",
]);

const formatEnum = z.enum(["SINGLE_IMAGE", "CAROUSEL", "REEL", "STORY"]);

const CreateFromSlotSchema = z.object({
  title: z.string().trim().min(3).max(200),
  topic: z.string().trim().max(500).optional(),
  format: formatEnum,
  objective: objectiveEnum,
  scheduledAt: z.coerce.date().optional(),
});

export async function createMarketingPost(
  input: z.infer<typeof CreateFromSlotSchema>,
): Promise<
  { success: true; postId: string } | { success: false; error: string }
> {
  try {
    const admin = await requireAdmin();
    const parsed = CreateFromSlotSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    const post = await prisma.marketingPost.create({
      data: {
        title: sanitizeText(parsed.data.title),
        topic: parsed.data.topic ? sanitizeText(parsed.data.topic) : null,
        format: parsed.data.format as MarketingPostFormat,
        objective: parsed.data.objective as MarketingPostObjective,
        status: MarketingPostStatus.IDEA,
        scheduledAt: parsed.data.scheduledAt ?? null,
        // CTA canônico já entra no rascunho: evita legenda sem link.
        caption: null,
        approvedBy: null,
        modelUsed: null,
      },
      select: { id: true },
    });

    console.info(
      JSON.stringify({
        event: "marketing.post_created",
        postId: post.id,
        by: admin.email,
        objective: parsed.data.objective,
      }),
    );

    return { success: true, postId: post.id };
  } catch (error) {
    if (isMissingTableError(error)) {
      return { success: false, error: SCHEMA_HINT };
    }
    console.error("[marketing.createMarketingPost]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao criar post.",
    };
  }
}

const SaveDraftSchema = z.object({
  postId: z.string().min(1),
  caption: z.string().max(4000),
  script: z.string().max(8000).optional().nullable(),
  firstComment: z.string().max(2000).optional().nullable(),
  carouselItems: z.number().int().min(0).max(20).default(0),
});

/**
 * Salva o rascunho **só se** passar na validação determinística.
 * Erros de validação voltam para a UI — não são engolidos.
 */
export async function saveMarketingDraft(
  input: z.infer<typeof SaveDraftSchema>,
): Promise<
  | { success: true; issues: ReturnType<typeof validateDraft>["issues"] }
  | { success: false; error: string; issues?: ReturnType<typeof validateDraft>["issues"] }
> {
  try {
    await requireAdmin();
    const parsed = SaveDraftSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    const post = await prisma.marketingPost.findUnique({
      where: { id: parsed.data.postId },
      select: { id: true, format: true, objective: true },
    });
    if (!post) return { success: false, error: "Post não encontrado." };

    const validation = validateDraft({
      format: post.format as MarketingFormatKey,
      objective: post.objective as MarketingObjectiveKey,
      caption: parsed.data.caption,
      script: parsed.data.script,
      carouselItems: parsed.data.carouselItems,
    });

    if (!validation.ok) {
      return {
        success: false,
        error: "Rascunho não passou na validação editorial.",
        issues: validation.issues,
      };
    }

    await prisma.marketingPost.update({
      where: { id: post.id },
      data: {
        caption: validation.sanitizedCaption,
        script: parsed.data.script ? sanitizeText(parsed.data.script) : null,
        firstComment: parsed.data.firstComment
          ? sanitizeText(parsed.data.firstComment)
          : null,
        status: MarketingPostStatus.DRAFT,
      },
    });

    return { success: true, issues: validation.issues };
  } catch (error) {
    console.error("[marketing.saveMarketingDraft]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao salvar rascunho.",
    };
  }
}

const ScheduleSchema = z.object({
  postId: z.string().min(1),
  scheduledAt: z.coerce.date(),
});

/** Aprova e agenda (na Fase 0 apenas marca `APPROVED`; publicar é fase 3). */
export async function approveMarketingPost(
  input: z.infer<typeof ScheduleSchema>,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const admin = await requireAdmin();
    const parsed = ScheduleSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Data de agendamento inválida." };
    }

    const post = await prisma.marketingPost.findUnique({
      where: { id: parsed.data.postId },
      select: { id: true, caption: true, format: true, status: true, _count: { select: { assets: true } } },
    });
    if (!post) return { success: false, error: "Post não encontrado." };
    if (!post.caption) {
      return { success: false, error: "Post sem legenda não pode ser aprovado." };
    }
    const needsMedia =
      post.format === MarketingPostFormat.SINGLE_IMAGE ||
      post.format === MarketingPostFormat.CAROUSEL;
    if (needsMedia && post._count.assets === 0) {
      return {
        success: false,
        error: "Post sem arte anexada. A Graph API exige mídia com URL pública.",
      };
    }

    await prisma.marketingPost.update({
      where: { id: post.id },
      data: {
        status: MarketingPostStatus.APPROVED,
        scheduledAt: parsed.data.scheduledAt,
        approvedBy: admin.email ?? "admin",
        approvedAt: new Date(),
        approvalChannel: MarketingApprovalChannel.ADMIN,
        rejectedReason: null,
      },
    });

    console.info(
      JSON.stringify({
        event: "marketing.post_approved",
        postId: post.id,
        by: admin.email,
        scheduledAt: parsed.data.scheduledAt.toISOString(),
      }),
    );
    return { success: true };
  } catch (error) {
    console.error("[marketing.approveMarketingPost]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao aprovar.",
    };
  }
}

const RejectSchema = z.object({
  postId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
});

export async function rejectMarketingPost(
  input: z.infer<typeof RejectSchema>,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const admin = await requireAdmin();
    const parsed = RejectSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Informe um motivo (3–500 caracteres)." };
    }
    await prisma.marketingPost.update({
      where: { id: parsed.data.postId },
      data: {
        status: MarketingPostStatus.REJECTED,
        rejectedReason: sanitizeText(parsed.data.reason),
        approvedBy: admin.email ?? "admin",
        approvedAt: new Date(),
        approvalChannel: MarketingApprovalChannel.ADMIN,
      },
    });
    return { success: true };
  } catch (error) {
    console.error("[marketing.rejectMarketingPost]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha ao rejeitar.",
    };
  }
}

/** Texto de CTA canônico por objetivo — a UI mostra, o humano não digita. */
export async function getCtaCatalog(): Promise<Record<MarketingObjectiveKey, string>> {
  return CTA_BY_OBJECTIVE;
}

// ─────────────────────────────────────────────────────────────────────────────
// Conexão Instagram (diagnóstico — só leitura na Graph API)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Roda o diagnóstico e grava o resultado em `InstagramConnection`.
 *
 * Env usado no servidor: `INSTAGRAM_ACCESS_TOKEN` (+ `META_APP_SECRET`).
 * O token **nunca** volta para o cliente — só o veredito e os checks.
 */
export async function checkInstagramConnection(): Promise<
  | { success: true; data: DiagnosticResult }
  | { success: false; error: string }
> {
  try {
    await requireAdmin();
    const result = await diagnoseInstagramConnection();

    // Persistir o resultado (background de auditoria); falha aqui não invalida o diagnóstico.
    try {
      const target = result.pages.find((p) => p.instagramUserId);
      if (target?.instagramUserId) {
        await prisma.instagramConnection.upsert({
          where: { igUserId: target.instagramUserId },
          create: {
            igUserId: target.instagramUserId,
            username: target.instagramUsername,
            accountType:
              result.checks.find((c) => c.id === "account_type")?.title.match(/BUSINESS|CREATOR/)?.[0] ??
              "UNKNOWN",
            lastCheckAt: new Date(result.checkedAt),
            lastCheckOk: result.canPublish,
            lastCheckError: result.canPublish
              ? null
              : (result.checks.find((c) => c.status === "error")?.detail ?? null),
          },
          update: {
            username: target.instagramUsername,
            lastCheckAt: new Date(result.checkedAt),
            lastCheckOk: result.canPublish,
            lastCheckError: result.canPublish
              ? null
              : (result.checks.find((c) => c.status === "error")?.detail ?? null),
          },
        });
      }
    } catch (persistError) {
      console.warn("[marketing.checkInstagramConnection] persist falhou", persistError);
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("[marketing.checkInstagramConnection]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Falha no diagnóstico.",
    };
  }
}

/** Placeholder de tipo para a fase de publicação (mantém o import vivo). */
export type MarketingPostWhere = Prisma.MarketingPostWhereInput;
