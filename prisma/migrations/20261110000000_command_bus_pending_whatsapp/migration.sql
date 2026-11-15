-- CreateEnum
CREATE TYPE "PendingActionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DISCARDED', 'EXPIRED', 'APPLIED');

-- CreateTable
CREATE TABLE "PendingAction" (
    "id" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "subject_key" TEXT NOT NULL,
    "subject_kind" VARCHAR(40) NOT NULL,
    "intent" VARCHAR(80) NOT NULL,
    "channel" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "signature" TEXT NOT NULL,
    "status" "PendingActionStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "discarded_at" TIMESTAMP(3),
    "result" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PendingAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppIdentity" (
    "id" TEXT NOT NULL,
    "phone_e164" VARCHAR(20) NOT NULL,
    "auth_user_id" TEXT NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'INVITED',
    "linked_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PendingAction_nonce_key" ON "PendingAction"("nonce");

-- CreateIndex
CREATE INDEX "PendingAction_subject_key_status_idx" ON "PendingAction"("subject_key", "status");

-- CreateIndex
CREATE INDEX "PendingAction_expires_at_idx" ON "PendingAction"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppIdentity_phone_e164_key" ON "WhatsAppIdentity"("phone_e164");

-- CreateIndex
CREATE INDEX "WhatsAppIdentity_auth_user_id_idx" ON "WhatsAppIdentity"("auth_user_id");

-- CreateIndex
CREATE INDEX "WhatsAppIdentity_auth_user_id_role_idx" ON "WhatsAppIdentity"("auth_user_id", "role");
