import type { NextRequest } from "next/server";
import { getMyFiscalProfile, updateMyFiscalProfile } from "@/app/actions/fiscal-profile";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { updateFiscalProfileSchema } from "@/lib/fiscal/validation";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

function fiscalError(message: string) {
  if (message === OFFICE_FINANCE_PLAN_ERROR || message.includes("Premium")) {
    return apiV1Error("PLAN_REQUIRED", message, 403);
  }
  if (message.includes("Não autenticado")) {
    return apiV1Error("UNAUTHORIZED", message, 401);
  }
  if (
    message.includes("perfil") ||
    message.includes("administrador") ||
    message.includes("Acesso restrito")
  ) {
    return apiV1Error("FORBIDDEN", message, 403);
  }
  return apiV1Error("FISCAL_FAILED", message, 400);
}

/** Dados fiscais do titular (ADMIN / Premium+). Sem certificado A1 — isso fica na web. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/me/fiscal");
  if (!auth.ok) return auth.response;

  const result = await getMyFiscalProfile();
  if (!result.success || !result.data) {
    return fiscalError(result.success ? "Perfil fiscal indisponível." : result.error);
  }

  const d = result.data;
  return apiV1Ok({
    fiscalRegime: d.fiscalRegime,
    professionalCpfMasked: d.professionalCpfMasked,
    professionalCnpjMasked: d.professionalCnpjMasked,
    carneLeaoOccupationCode: d.carneLeaoOccupationCode,
    profession: d.profession,
    nfseServiceCode: d.nfseServiceCode,
    nfseIssAliquotaPercent: d.nfseIssAliquotaPercent,
    issuerRazaoSocial: d.issuerRazaoSocial,
    issuerInscricaoMunicipal: d.issuerInscricaoMunicipal,
    issuerCodigoMunicipio: d.issuerCodigoMunicipio,
    issuerAddressLogradouro: d.issuerAddressLogradouro,
    issuerAddressNumero: d.issuerAddressNumero,
    issuerAddressBairro: d.issuerAddressBairro,
    issuerAddressCidade: d.issuerAddressCidade,
    issuerAddressUf: d.issuerAddressUf,
    issuerAddressCep: d.issuerAddressCep,
    /** Certificado A1 / BYOK Notaas só na web. */
    issuerSetupOnWeb: true,
    webProfileUrl: "https://www.aievolui.com.br/dashboard/profile",
  });
}

/** Atualiza regime e dados fiscais (CPF/CNPJ, códigos, endereço emissor). */
export async function PATCH(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/me/fiscal/patch");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = updateFiscalProfileSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((issue) => issue.message).join(" "),
      400,
    );
  }

  const updated = await updateMyFiscalProfile(parsed.data);
  if (!updated.success) {
    return fiscalError(updated.error);
  }

  const refreshed = await getMyFiscalProfile();
  if (!refreshed.success || !refreshed.data) {
    return apiV1Ok({ saved: true });
  }

  const d = refreshed.data;
  return apiV1Ok({
    saved: true,
    fiscalRegime: d.fiscalRegime,
    professionalCpfMasked: d.professionalCpfMasked,
    professionalCnpjMasked: d.professionalCnpjMasked,
    carneLeaoOccupationCode: d.carneLeaoOccupationCode,
    profession: d.profession,
    nfseServiceCode: d.nfseServiceCode,
    nfseIssAliquotaPercent: d.nfseIssAliquotaPercent,
    issuerRazaoSocial: d.issuerRazaoSocial,
    issuerInscricaoMunicipal: d.issuerInscricaoMunicipal,
    issuerCodigoMunicipio: d.issuerCodigoMunicipio,
    issuerAddressLogradouro: d.issuerAddressLogradouro,
    issuerAddressNumero: d.issuerAddressNumero,
    issuerAddressBairro: d.issuerAddressBairro,
    issuerAddressCidade: d.issuerAddressCidade,
    issuerAddressUf: d.issuerAddressUf,
    issuerAddressCep: d.issuerAddressCep,
    issuerSetupOnWeb: true,
    webProfileUrl: "https://www.aievolui.com.br/dashboard/profile",
  });
}
