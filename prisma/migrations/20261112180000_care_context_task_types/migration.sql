-- AlterEnum: tipos de tarefa de cuidado (genéricos; vacina/marco/triagem)
ALTER TYPE "HealthTaskType" ADD VALUE 'VACCINE';
ALTER TYPE "HealthTaskType" ADD VALUE 'SCREENING';
ALTER TYPE "HealthTaskType" ADD VALUE 'CARE_MILESTONE';
ALTER TYPE "HealthTaskType" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "HealthProfile" ADD COLUMN "care_context" JSONB;
