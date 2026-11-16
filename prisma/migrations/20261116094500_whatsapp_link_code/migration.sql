-- CreateTable
CREATE TABLE "WhatsAppLinkCode" (
    "id" TEXT NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "auth_user_id" TEXT NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppLinkCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppLinkCode_code_hash_key" ON "WhatsAppLinkCode"("code_hash");

-- CreateIndex
CREATE INDEX "WhatsAppLinkCode_auth_user_id_expires_at_idx" ON "WhatsAppLinkCode"("auth_user_id", "expires_at");
