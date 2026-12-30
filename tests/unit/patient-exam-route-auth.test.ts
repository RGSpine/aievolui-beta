// @ts-nocheck
/**
 * Testes de contrato HTTP da rota `/api/patient-exams/[examId]/file`.
 *
 * Exercita o handler REAL (`src/app/api/patient-exams/[examId]/file/route.ts`)
 * com mocks de dependências injetados globalmente (sem banco e sem Supabase).
 * Prova:
 *   - Sem sessão → 401 (nunca chega ao Storage).
 *   - Autenticado sem direito → 403.
 *   - Autenticado com direito → 302 para signed URL de curta duração.
 *   - `?download=1` força `Content-Disposition: attachment` na assinatura.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { NextRequest } from "next/server";

const STATE_KEY = "__patientExamFileRouteState__";

type RouteState = {
  auth:
    | {
        ok: true;
        ctx: {
          authUserId: string;
          email: string | null;
          dbUser: {
            id: string;
            email: string | null;
            plan: string | null;
            isInfluencer: boolean;
          };
        };
      }
    | { ok: false; reason: "missing_credentials" | "invalid_token" | "checkout_required" };
  scope: { tenantId: string; activeIntraUser: null; denied: boolean } | null;
  ownExam: {
    id: string;
    patientId: string;
    title: string | null;
    fileType: string;
    storagePath: string | null;
    fileUrl: string;
  } | null;
  scopedExam: {
    id: string;
    patientId: string;
    title: string | null;
    fileType: string;
    storagePath: string | null;
    fileUrl: string;
  } | null;
  signedUrl: string | null;
  signedCalls: Array<{ objectPath: string; ttl: number; download?: { fileName: string } }>;
  auditCalls: Array<Record<string, unknown>>;
  allowPlan: boolean;
};

const state: RouteState = {
  auth: { ok: false, reason: "missing_credentials" },
  scope: null,
  ownExam: null,
  scopedExam: null,
  signedUrl: "https://storage.example/signed/laudo.pdf?exp=1800000060",
  signedCalls: [],
  auditCalls: [],
  allowPlan: true,
};

(globalThis as Record<string, unknown>)[STATE_KEY] = state;

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const MOCKS: Record<string, string> = {
  "@/lib/auth/request-auth": `
    export function extractBearerToken() { return null; }
    export async function authenticateRequest() {
      return globalThis.${STATE_KEY}.auth;
    }
  `,
  "@/lib/intra-user/patient-access": `
    export async function getPatientAccessScope() {
      return globalThis.${STATE_KEY}.scope;
    }
  `,
  "@/lib/patient-exam-storage": `
    export const PATIENT_EXAM_SIGNED_URL_TTL_SECONDS = 60;
    export function buildPatientExamDownloadName() { return "laudo.pdf"; }
    export function resolveExamStoragePath(exam) { return exam.storagePath || null; }
    export async function createPatientExamSignedUrl(objectPath, ttl, download) {
      globalThis.${STATE_KEY}.signedCalls.push({ objectPath, ttl, download });
      return globalThis.${STATE_KEY}.signedUrl;
    }
  `,
  "@/lib/patient-exam-access-log": `
    export async function logPatientExamAccess(entry) {
      globalThis.${STATE_KEY}.auditCalls.push(entry);
    }
  `,
  "@/lib/plan-limits": `
    export function canAccessPatientDocumentsTab() {
      return globalThis.${STATE_KEY}.allowPlan;
    }
  `,
  "@/lib/supabase-server": `
    export async function createSupabaseServerClient() {
      return { auth: { getUser: async () => ({ data: { user: null }, error: null }) } };
    }
  `,
  "@/lib/rate-limit": `
    export async function enforceRateLimit() { return { allowed: true, resetIn: 0 }; }
    export const DOCUMENT_SHARE_REDIRECT_RATE_LIMIT = { maxRequests: 60, windowSeconds: 60 };
  `,
  "@/lib/prisma": `
    export const prisma = {
      patientExam: {
        findFirst: async ({ where }) => {
          const st = globalThis.${STATE_KEY};
          if (where && where.patient && where.patient.authUserId) return st.ownExam;
          return st.scopedExam;
        },
      },
    };
  `,
  "@/lib/intra-user/patient-scope": `
    export function buildPatientScopeWhere(args) {
      return { __scoped: true, tenantId: args.tenantId };
    }
  `,
  "@/lib/patient-clinical-scope": `
    export const clinicalPatientWhere = { agendaOnly: false };
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (MOCKS[specifier]) {
      return { url: `mock:${specifier}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("mock:")) {
      const key = url.slice("mock:".length);
      return { format: "module", source: MOCKS[key] ?? "export {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

function examFixture() {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    patientId: "22222222-2222-4222-8222-222222222222",
    title: "Laudo",
    fileType: "application/pdf",
    storagePath: "tenant/patient/laudo.pdf",
    fileUrl: "exam-storage://tenant/patient/laudo.pdf",
  };
}

function makeRequest(url: string) {
  return new NextRequest(new URL(url, "http://localhost:3000"));
}

async function main() {
  const routePath = pathToFileURL(
    path.join(rootDir, "src/app/api/patient-exams/[examId]/file/route.ts"),
  ).href;
  const route = await import(routePath);
  const GET = route.GET as (
    req: NextRequest,
    ctx: { params: Promise<{ examId: string }> },
  ) => Promise<Response>;

  function reset() {
    state.auth = { ok: false, reason: "missing_credentials" };
    state.scope = null;
    state.ownExam = null;
    state.scopedExam = null;
    state.signedUrl = "https://storage.example/signed/laudo.pdf?exp=1800000060";
    state.signedCalls = [];
    state.auditCalls = [];
    state.allowPlan = true;
  }

  describe("GET /api/patient-exams/[examId]/file — autenticação", () => {
    beforeEach(reset);

    it("sem login devolve 401 e nunca emite signed URL", async () => {
      const res = await GET(
        makeRequest("http://localhost:3000/api/patient-exams/x/file"),
        { params: Promise.resolve({ examId: "x" }) },
      );
      assert.equal(res.status, 401);
      assert.equal(state.signedCalls.length, 0);
      assert.equal(res.headers.get("cache-control"), "no-store");
    });

    it("token inválido devolve 401", async () => {
      state.auth = { ok: false, reason: "invalid_token" };
      const res = await GET(
        makeRequest("http://localhost:3000/api/patient-exams/x/file"),
        { params: Promise.resolve({ examId: "x" }) },
      );
      assert.equal(res.status, 401);
      assert.equal(state.signedCalls.length, 0);
    });
  });

  describe("GET /api/patient-exams/[examId]/file — autorização", () => {
    beforeEach(() => {
      reset();
      state.auth = {
        ok: true,
        ctx: {
          authUserId: "auth-user-other",
          email: "other@example.com",
          dbUser: { id: "tenant-other", email: "other@example.com", plan: "PRO", isInfluencer: false },
        },
      };
    });

    it("profissional sem perfil Intra User ativo → 403 (fail-closed)", async () => {
      const res = await GET(
        makeRequest("http://localhost:3000/api/patient-exams/x/file"),
        { params: Promise.resolve({ examId: "x" }) },
      );
      assert.equal(res.status, 403);
      assert.equal(state.signedCalls.length, 0);
    });

    it("usuário autenticado de outro tenant/paciente → 403", async () => {
      state.scope = { tenantId: "tenant-other", activeIntraUser: null, denied: false };
      state.scopedExam = null;
      const res = await GET(
        makeRequest("http://localhost:3000/api/patient-exams/outro-exame/file"),
        { params: Promise.resolve({ examId: "outro-exame" }) },
      );
      assert.equal(res.status, 403);
      assert.equal(state.signedCalls.length, 0);
      assert.equal(state.auditCalls.length, 0);
    });

    it("paciente titular acessa o próprio exame → 302 + auditoria", async () => {
      state.auth = {
        ok: true,
        ctx: {
          authUserId: "auth-paciente-1",
          email: "paciente@example.com",
          dbUser: { id: "user-fallback", email: "paciente@example.com", plan: null, isInfluencer: false },
        },
      };
      state.ownExam = examFixture();
      const res = await GET(
        makeRequest(
          "http://localhost:3000/api/patient-exams/11111111-1111-4111-8111-111111111111/file",
        ),
        { params: Promise.resolve({ examId: "11111111-1111-4111-8111-111111111111" }) },
      );
      assert.equal(res.status, 302);
      assert.equal(res.headers.get("location"), state.signedUrl);
      assert.equal(res.headers.get("cache-control"), "no-store, no-cache, must-revalidate");
      assert.equal(res.headers.get("referrer-policy"), "no-referrer");
      assert.equal(state.signedCalls.length, 1);
      assert.equal(state.signedCalls[0].ttl, 60);
      assert.equal(state.auditCalls.length, 1);
      assert.equal(state.auditCalls[0].actorAuthUserId, "auth-paciente-1");
      assert.equal(state.auditCalls[0].context, "exam_file");
    });

    it("profissional autorizado com `?download=1` recebe signed URL com attachment e log", async () => {
      state.auth = {
        ok: true,
        ctx: {
          authUserId: "auth-prof-1",
          email: "prof@example.com",
          dbUser: { id: "tenant-prof-1", email: "prof@example.com", plan: "PRO", isInfluencer: false },
        },
      };
      state.scope = { tenantId: "tenant-prof-1", activeIntraUser: null, denied: false };
      state.scopedExam = examFixture();
      const res = await GET(
        makeRequest(
          "http://localhost:3000/api/patient-exams/11111111-1111-4111-8111-111111111111/file?download=1",
        ),
        { params: Promise.resolve({ examId: "11111111-1111-4111-8111-111111111111" }) },
      );
      assert.equal(res.status, 302);
      assert.equal(state.signedCalls[0].download?.fileName, "laudo.pdf");
      assert.equal(state.auditCalls[0].download, true);
      assert.equal(state.auditCalls[0].actorUserId, "tenant-prof-1");
    });

    it("plano sem acesso a documentos → 403", async () => {
      state.allowPlan = false;
      state.scope = { tenantId: "tenant-prof-1", activeIntraUser: null, denied: false };
      const res = await GET(
        makeRequest(
          "http://localhost:3000/api/patient-exams/11111111-1111-4111-8111-111111111111/file",
        ),
        { params: Promise.resolve({ examId: "11111111-1111-4111-8111-111111111111" }) },
      );
      assert.equal(res.status, 403);
      assert.equal(state.signedCalls.length, 0);
    });
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
