-- CreateEnum
CREATE TYPE "HealthProfileMemberRole" AS ENUM ('OWNER', 'GUARDIAN', 'CAREGIVER', 'VIEWER');

-- CreateEnum
CREATE TYPE "HealthProfileMemberStatus" AS ENUM ('INVITED', 'ACTIVE', 'REVOKED');

-- CreateTable
CREATE TABLE "HealthProfileMember" (
    "id" TEXT NOT NULL,
    "health_profile_id" TEXT NOT NULL,
    "member_patient_id" TEXT,
    "invited_email" VARCHAR(320),
    "invited_name" VARCHAR(200),
    "role" "HealthProfileMemberRole" NOT NULL DEFAULT 'CAREGIVER',
    "status" "HealthProfileMemberStatus" NOT NULL DEFAULT 'INVITED',
    "scopes" JSONB NOT NULL DEFAULT '["VIEW"]',
    "invite_token_hash" VARCHAR(128),
    "invite_expires_at" TIMESTAMPTZ(6),
    "invited_by_patient_id" TEXT NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProfileMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HealthProfileMember_invite_token_hash_key" ON "HealthProfileMember"("invite_token_hash");

-- CreateIndex
CREATE INDEX "HealthProfileMember_health_profile_id_status_idx" ON "HealthProfileMember"("health_profile_id", "status");

-- CreateIndex
CREATE INDEX "HealthProfileMember_member_patient_id_status_idx" ON "HealthProfileMember"("member_patient_id", "status");

-- CreateIndex
CREATE INDEX "HealthProfileMember_invited_email_status_idx" ON "HealthProfileMember"("invited_email", "status");

-- AddForeignKey
ALTER TABLE "HealthProfileMember" ADD CONSTRAINT "HealthProfileMember_health_profile_id_fkey" FOREIGN KEY ("health_profile_id") REFERENCES "HealthProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthProfileMember" ADD CONSTRAINT "HealthProfileMember_member_patient_id_fkey" FOREIGN KEY ("member_patient_id") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthProfileMember" ADD CONSTRAINT "HealthProfileMember_invited_by_patient_id_fkey" FOREIGN KEY ("invited_by_patient_id") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
