-- Marketing / Diretor de Marketing — Fase 0.
-- Cria o pipeline editorial (pauta → rascunho → aprovação → publicação) e a
-- conexão com a Graph API do Instagram. Nenhuma publicação acontece nesta fase:
-- o agente só gera rascunhos e espera aprovação explícita do dono.

-- CreateEnum
CREATE TYPE "MarketingPostStatus" AS ENUM ('IDEA', 'DRAFT', 'AWAITING_APPROVAL', 'APPROVED', 'REJECTED', 'PUBLISHED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketingPostFormat" AS ENUM ('SINGLE_IMAGE', 'CAROUSEL', 'REEL', 'STORY');

-- CreateEnum
CREATE TYPE "MarketingPostObjective" AS ENUM ('AWARENESS', 'CONSIDERATION', 'CONVERSION_B2C', 'CONVERSION_PRO');

-- CreateEnum
CREATE TYPE "MarketingApprovalChannel" AS ENUM ('ADMIN', 'WHATSAPP', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "MarketingAssetKind" AS ENUM ('CAROUSEL_SLIDE', 'COVER', 'REEL_SCRIPT');

-- CreateTable
CREATE TABLE "MarketingPost" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "topic" VARCHAR(500),
    "format" "MarketingPostFormat" NOT NULL,
    "objective" "MarketingPostObjective" NOT NULL,
    "status" "MarketingPostStatus" NOT NULL DEFAULT 'IDEA',
    "caption" TEXT,
    "script" TEXT,
    "first_comment" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "instagram_media_id" VARCHAR(200),
    "publish_payload" JSONB,
    "last_error" VARCHAR(1000),
    "approval_channel" "MarketingApprovalChannel",
    "approved_by" VARCHAR(200),
    "approved_at" TIMESTAMP(3),
    "rejected_reason" VARCHAR(1000),
    "model_used" VARCHAR(80),
    "estimated_cost_cents" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingAsset" (
    "id" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    "kind" "MarketingAssetKind" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "storage_path" VARCHAR(500) NOT NULL,
    "public_url" VARCHAR(1000) NOT NULL,
    "mime_type" VARCHAR(80) NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "alt_text" VARCHAR(1000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstagramConnection" (
    "id" TEXT NOT NULL,
    "ig_user_id" VARCHAR(80),
    "username" VARCHAR(80),
    "account_type" VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN',
    "facebook_page_id" VARCHAR(80),
    "access_token" TEXT,
    "token_expires_at" TIMESTAMP(3),
    "last_check_at" TIMESTAMP(3),
    "last_check_ok" BOOLEAN NOT NULL DEFAULT false,
    "last_check_error" VARCHAR(1000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstagramConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketingPost_status_scheduled_at_idx" ON "MarketingPost"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "MarketingPost_objective_created_at_idx" ON "MarketingPost"("objective", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAsset_post_id_kind_position_key" ON "MarketingAsset"("post_id", "kind", "position");

-- CreateIndex
CREATE UNIQUE INDEX "InstagramConnection_ig_user_id_key" ON "InstagramConnection"("ig_user_id");

-- AddForeignKey
ALTER TABLE "MarketingAsset" ADD CONSTRAINT "MarketingAsset_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "MarketingPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
