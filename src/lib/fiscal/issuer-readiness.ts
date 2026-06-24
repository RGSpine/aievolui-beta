import type {
  FiscalCertificateStatus,
  FiscalIssuerProfile,
  FiscalIssuerStatus,
} from "@prisma/client";

export type FiscalIssuerReadiness = {
  status: FiscalIssuerStatus;
  certificateStatus: FiscalCertificateStatus;
  canEmit: boolean;
  missingSteps: string[];
  apiKeyPrefix: string | null;
  certificateValidUntil: Date | null;
  certificateDaysUntilExp: number | null;
  lastError: string | null;
};

export function listIssuerMissingSteps(
  issuer: Pick<
    FiscalIssuerProfile,
    | "status"
    | "certificateStatus"
    | "encryptedProjectApiKey"
    | "externalProjectId"
    | "razaoSocial"
    | "addressCidade"
    | "addressUf"
    | "addressCep"
    | "codigoMunicipio"
  > | null,
): string[] {
  const missing: string[] = [];
  if (!issuer) {
    missing.push("Ativar emitente NFS-e no perfil");
    return missing;
  }
  if (!issuer.razaoSocial?.trim()) missing.push("Razão social do consultório");
  if (!issuer.addressCidade?.trim() || !issuer.addressUf?.trim()) {
    missing.push("Endereço do consultório (cidade/UF)");
  }
  if (!issuer.addressCep?.trim()) missing.push("CEP do consultório");
  if (!issuer.externalProjectId) missing.push("Registo do emitente no Notaas");
  if (issuer.certificateStatus !== "ACTIVE") {
    missing.push("Certificado digital A1 (.pfx)");
  }
  if (!issuer.encryptedProjectApiKey) missing.push("Chave de emissão do projeto");
  return missing;
}

export function resolveIssuerReadiness(
  issuer: FiscalIssuerProfile | null,
): FiscalIssuerReadiness {
  const missingSteps = listIssuerMissingSteps(issuer);
  const canEmit =
    issuer != null &&
    issuer.status === "CERTIFICATE_ACTIVE" &&
    issuer.certificateStatus === "ACTIVE" &&
    Boolean(issuer.encryptedProjectApiKey) &&
    Boolean(issuer.externalProjectId);

  return {
    status: issuer?.status ?? "PENDING_SETUP",
    certificateStatus: issuer?.certificateStatus ?? "NONE",
    canEmit,
    missingSteps,
    apiKeyPrefix: issuer?.apiKeyPrefix ?? null,
    certificateValidUntil: issuer?.certificateValidUntil ?? null,
    certificateDaysUntilExp: issuer?.certificateDaysUntilExp ?? null,
    lastError: issuer?.lastError ?? null,
  };
}

export const ISSUER_STATUS_LABEL: Record<FiscalIssuerStatus, string> = {
  PENDING_SETUP: "Emitente não configurado",
  PROJECT_REGISTERED: "Aguarda certificado A1",
  CERTIFICATE_ACTIVE: "Pronto para emitir",
  ERROR: "Erro no emitente",
};

export const CERTIFICATE_STATUS_LABEL: Record<FiscalCertificateStatus, string> = {
  NONE: "Sem certificado",
  ACTIVE: "Certificado ativo",
  EXPIRED: "Certificado expirado",
  ERROR: "Erro no certificado",
};
