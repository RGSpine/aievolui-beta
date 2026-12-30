// @ts-nocheck
/**
 * Contrato HTTP de `POST /api/patient-exams/[examId]/file-link`.
 *
 * Prova que clientes nativos obtêm uma signed URL de curta duração via
 * `Authorization: Bearer` (sem JWT na query string), com as mesmas garantias
 * de autorização/auditoria da rota `GET .../file`.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { NextRequest } from "next/server";

const STATE_KEY = "__patientExamFileLinkRouteState__";

type LinkState = {
  auth:
    | {
        ok: true;
        method: "bearer" | "cookie";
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
  scopedExam: never | null;
  signedUrl: string | null;
  signedCalls: Array<{ objectPath: string; ttl: number; download?: { fileName: string } }>;
  auditCalls: Array<Record<string, unknown>>;
  allowPlan: boolean;
};

const state: LinkState = {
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
    export function extractBearerToken(request) {
      const header = request.headers.get("authorization");
      if (!header) return null;
      const match = /^Bearer\\s+(.+)$/i.exec(header.trim());
      return match?.[1]?.trim() || null;
    }
    export async function authenticateRequest() {
      return globalThis.${STATE_KEY}.auth;
    }
  `,
  "@/lib/intra-user/patient-access": `
    export async function getPatientAccessScope() { return globalThis.${STATE_KEY}.scope; }
  `,
  "@/lib/patient-exam-storage": `
    export const PATIENT_EXAM_SIGNED_URL_TTL_SECONDS = 60;
    export function buildPatientExamDownloadName(exam) { return (exam.title || "documento") + ".pdf"; }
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
    export function canAccessPatientDocumentsTab() { return globalThis.${STATE_KEY}.allowPlan; }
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
    export function buildPatientScopeWhere(args) { return { __scoped: true, tenantId: args.tenantId }; }
  `,
  "@/lib/patient-clinical-scope": `
    export const clinicalPatientWhere = { agendaOnly: false };
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (MOCKS[specifier]) return { url: `mock:${specifier}`, shortCircuit: true };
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

const EXAM_ID = "11111111-1111-4111-8111-111111111111";

function bearerRequest(url: string) {
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method: "POST",
    headers: { authorization: "Bearer eyJ.test.token" },
  });
}

async function main() {
  const routePath = pathToFileURL(
    path.join(rootDir, "src/app/api/patient-exams/[examId]/file-link/route.ts"),
  ).href;
  const route = await import(routePath);
  const POST = route.POST as (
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

  describe("POST /api/patient-exams/[examId]/file-link", () => {
    beforeEach(reset);

    it("sem Authorization → 401 mesmo com sessão de cookie", async () => {
      state.auth = {
        ok: true,
        method: "cookie",
        ctx: {
          authUserId: "auth-prof-1",
          email: "prof@example.com",
          dbUser: { id: "tenant-1", email: "prof@example.com", plan: "PRO", isInfluencer: false },
        },
      };
      const res = await POST(
        new NextRequest(new URL(`http://localhost:3000/api/patient-exams/${EXAM_ID}/file-link`), {
          method: "POST",
        }),
        { params: Promise.resolve({ examId: EXAM_ID }) },
      );
      assert.equal(res.status, 401);
      assert.equal(state.signedCalls.length, 0);
    });

    it("Bearer sem direito no tenant → 403", async () => {
      state.auth = {
        ok: true,
        method: "bearer",
        ctx: {
          authUserId: "auth-prof-other",
          email: "other@example.com",
          dbUser: { id: "tenant-other", email: "other@example.com", plan: "PRO", isInfluencer: false },
        },
      };
      state.scope = { tenantId: "tenant-other", activeIntraUser: null, denied: false };
      const res = await POST(bearerRequest(`/api/patient-exams/${EXAM_ID}/file-link`), {
        params: Promise.resolve({ examId: EXAM_ID }),
      });
      assert.equal(res.status, 403);
      assert.equal(state.signedCalls.length, 0);
      assert.equal(state.auditCalls.length, 0);
    });

    it("paciente titular com Bearer recebe signed URL em JSON e é auditado", async () => {
      state.auth = {
        ok: true,
        method: "bearer",
        ctx: {
          authUserId: "auth-pac-1",
          email: "paciente@example.com",
          dbUser: { id: "user-fallback", email: "paciente@example.com", plan: null, isInfluencer: false },
        },
      };
      state.ownExam = {
        id: EXAM_ID,
        patientId: "22222222-2222-4222-8222-222222222222",
        title: "Laudo",
        fileType: "application/pdf",
        storagePath: "tenant/patient/laudo.pdf",
        fileUrl: "exam-storage://tenant/patient/laudo.pdf",
      };
      const res = await POST(bearerRequest(`/api/patient-exams/${EXAM_ID}/file-link?download=1`), {
        params: Promise.resolve({ examId: EXAM_ID }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.url, state.signedUrl);
      assert.equal(body.expiresInSeconds, 60);
      assert.equal(state.signedCalls[0].ttl, 60);
      assert.equal(state.signedCalls[0].download?.fileName, "Laudo.pdf");
      assert.equal(state.auditCalls[0].actorAuthUserId, "auth-pac-1");
      assert.equal(res.headers.get("cache-control"), "no-store");
    });
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
