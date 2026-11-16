-- CreateEnum
CREATE TYPE "CareScheduleKind" AS ENUM ('VACCINE', 'MILESTONE', 'APPOINTMENT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CareScheduleStatus" AS ENUM ('PENDING', 'DONE', 'SKIPPED');

-- CreateTable
CREATE TABLE "CareScheduleItem" (
    "id" TEXT NOT NULL,
    "health_profile_id" TEXT NOT NULL,
    "kind" "CareScheduleKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "due_at" DATE,
    "window_start" DATE,
    "window_end" DATE,
    "status" "CareScheduleStatus" NOT NULL DEFAULT 'PENDING',
    "completed_at" TIMESTAMP(3),
    "source" VARCHAR(40) NOT NULL DEFAULT 'manual',
    "reference_code" VARCHAR(80),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareScheduleItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CareScheduleItem_health_profile_id_reference_code_key" ON "CareScheduleItem"("health_profile_id", "reference_code");

-- CreateIndex
CREATE INDEX "CareScheduleItem_health_profile_id_status_due_at_idx" ON "CareScheduleItem"("health_profile_id", "status", "due_at");

-- AddForeignKey
ALTER TABLE "CareScheduleItem" ADD CONSTRAINT "CareScheduleItem_health_profile_id_fkey" FOREIGN KEY ("health_profile_id") REFERENCES "HealthProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
