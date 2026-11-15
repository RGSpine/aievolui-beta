import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { getPatientAccessScope, requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { findSimilarPatientsForUser } from "@/lib/patients/find-similar-patients";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Homônimos / nomes parecidos (Profissional+). Query: `?q=nome`. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/patients/similar",
  );
  if (!auth.ok) return auth.response;

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return apiV1Ok({ similarPatients: [] as const });
  }

  // Preferir escopo resolvido via headers Intra User (Bearer).
  const scope =
    (await getPatientAccessScope()) ??
    ({
      tenantId: auth.ctx.dbUser.id,
      activeIntraUser: intra.activeIntraUser,
      denied: false,
    } as const);

  const result = await findSimilarPatientsForUser({
    userId: auth.ctx.dbUser.id,
    email: auth.ctx.email,
    plan: auth.ctx.dbUser.plan,
    isInfluencer: auth.ctx.dbUser.isInfluencer,
    patientName: q,
    scope,
  });

  if (!result.success) {
    return apiV1Error("SIMILAR_FAILED", result.error, 400);
  }

  return apiV1Ok({
    similarPatients: result.similarPatients.map((p) => ({
      id: p.id,
      name: p.name,
      age: p.age,
      diagnosis: p.diagnosis,
      evolutionCount: p.evolutionCount,
    })),
  });
}
