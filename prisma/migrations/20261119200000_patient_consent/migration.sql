-- Consentimento de dados sensíveis no fluxo B2C (LGPD art. 11, I).
--
-- ADITIVA E NÃO DESTRUTIVA: tabela nova, nenhum dado existente é tocado.
-- Registros antigos simplesmente não existem → o app trata como "não consentido"
-- e pede o consentimento no próximo acesso à área de saúde.
--
-- APPEND-ONLY por convenção de aplicação: revogar grava `revoked_at`, nunca
-- apaga a linha. Não há trigger bloqueando UPDATE porque a própria revogação
-- é um UPDATE — a garantia é do código (`src/lib/b2c/consent.ts`).
--
-- NOTA DE CUSTO: pacientes criados ANTES desta migração vão ver o bloco de
-- consentimento no próximo acesso à área de saúde. É intencional.

CREATE TABLE "PatientConsent" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "health_profile_id" TEXT,
    "purpose" VARCHAR(48) NOT NULL,
    "document_version" VARCHAR(32) NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(400),
    "guardian_note" VARCHAR(200),

    CONSTRAINT "PatientConsent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PatientConsent_patient_id_purpose_granted_at_idx"
    ON "PatientConsent"("patient_id", "purpose", "granted_at");

CREATE INDEX "PatientConsent_patient_id_revoked_at_idx"
    ON "PatientConsent"("patient_id", "revoked_at");

ALTER TABLE "PatientConsent"
    ADD CONSTRAINT "PatientConsent_patient_id_fkey"
    FOREIGN KEY ("patient_id") REFERENCES "Patient"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
