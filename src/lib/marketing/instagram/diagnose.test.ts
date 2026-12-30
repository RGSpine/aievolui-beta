import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  diagnoseInstagramConnection,
  readMetaCredentials,
} from "@/lib/marketing/instagram/diagnose";

/**
 * Testes do diagnóstico com `fetch` mockado — nenhuma chamada real à Meta.
 * O foco é o **veredito**: cada cenário tem que produzir o `canPublish` certo.
 */

type Route = (url: string) => { status?: number; body: unknown } | undefined;

const realFetch = globalThis.fetch;
let routes: Route[] = [];

function mockFetch() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    for (const route of routes) {
      const hit = route(url);
      if (hit) {
        return new Response(JSON.stringify(hit.body), {
          status: hit.status ?? 200,
          headers: { "content-type": "application/json" },
        });
      }
    }
    return new Response(JSON.stringify({ error: { message: "rota não mockada", code: 1 } }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

beforeEach(() => {
  routes = [];
  mockFetch();
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

const creds = { accessToken: "tok_test", appSecret: "secret" };

function routeMe() {
  return { status: 200, body: { id: "user_1", name: "Róberto" } };
}

function routeDebugToken(scopes: string[], expiresInDays = 50) {
  return {
    status: 200,
    body: {
      data: {
        is_valid: true,
        expires_at: Math.floor(Date.now() / 1000) + expiresInDays * 86_400,
        scopes,
      },
    },
  };
}

function routeAccounts(
  pages: Array<{ id: string; name: string; ig?: { id: string; username: string } }>,
) {
  return {
    status: 200,
    body: {
      data: pages.map((p) => ({
        id: p.id,
        name: p.name,
        ...(p.ig ? { instagram_business_account: p.ig } : {}),
      })),
    },
  };
}

describe("readMetaCredentials", () => {
  it("devolve null sem INSTAGRAM_ACCESS_TOKEN", () => {
    assert.equal(readMetaCredentials({} as NodeJS.ProcessEnv), null);
  });

  it("lê token e app secret", () => {
    const c = readMetaCredentials({
      INSTAGRAM_ACCESS_TOKEN: "abc",
      META_APP_SECRET: "xyz",
    } as unknown as NodeJS.ProcessEnv);
    assert.deepEqual(c, { accessToken: "abc", appSecret: "xyz" });
  });

  it("app secret é opcional", () => {
    const c = readMetaCredentials({
      INSTAGRAM_ACCESS_TOKEN: "abc",
    } as unknown as NodeJS.ProcessEnv);
    assert.deepEqual(c, { accessToken: "abc" });
  });
});

describe("diagnoseInstagramConnection", () => {
  it("sem credenciais: configured=false e canPublish=false", async () => {
    const result = await diagnoseInstagramConnection(null);
    assert.equal(result.configured, false);
    assert.equal(result.canPublish, false);
    assert.equal(result.checks[0]?.id, "credentials");
  });

  it("token inválido (code 190) para o diagnóstico com ação clara", async () => {
    routes.push((url) =>
      url.includes("/me?") || url.endsWith("/me?fields=id,name&access_token=tok_test")
        ? { status: 401, body: { error: { message: "Invalid token", code: 190 } } }
        : undefined,
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.canPublish, false);
    const tokenCheck = result.checks.find((c) => c.id === "token_valid");
    assert.equal(tokenCheck?.status, "error");
    assert.match(tokenCheck?.action ?? "", /longa duração/);
  });

  it("conta Business com Página vinculada e permissão: canPublish=true", async () => {
    routes.push(
      (url) => (url.includes("/me?fields=id,name") ? routeMe() : undefined),
      (url) => (url.includes("/debug_token") ? routeDebugToken(["instagram_basic", "instagram_content_publish", "pages_show_list"]) : undefined),
      (url) => (url.includes("/me/accounts") ? routeAccounts([{ id: "pg_1", name: "AI Evolui", ig: { id: "ig_1", username: "aievolui" } }]) : undefined),
      (url) => (url.includes("/ig_1?") ? { status: 200, body: { id: "ig_1", username: "aievolui", account_type: "BUSINESS" } } : undefined),
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.canPublish, true);
    assert.equal(result.pages[0]?.instagramUsername, "aievolui");
  });

  it("sem permissão de publicação: canPublish=false", async () => {
    routes.push(
      (url) => (url.includes("/me?fields=id,name") ? routeMe() : undefined),
      (url) => (url.includes("/debug_token") ? routeDebugToken(["instagram_basic"]) : undefined),
      (url) => (url.includes("/me/accounts") ? routeAccounts([{ id: "pg_1", name: "AI Evolui", ig: { id: "ig_1", username: "aievolui" } }]) : undefined),
      (url) => (url.includes("/ig_1?") ? { status: 200, body: { id: "ig_1", account_type: "BUSINESS" } } : undefined),
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.canPublish, false);
    assert.equal(result.checks.find((c) => c.id === "publish_permission")?.status, "error");
  });

  it("Página sem Instagram vinculado: aponta como vincular", async () => {
    routes.push(
      (url) => (url.includes("/me?fields=id,name") ? routeMe() : undefined),
      (url) => (url.includes("/debug_token") ? routeDebugToken(["instagram_basic", "instagram_content_publish"]) : undefined),
      (url) => (url.includes("/me/accounts") ? routeAccounts([{ id: "pg_1", name: "Fly Fisioterapia Esportiva" }]) : undefined),
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.canPublish, false);
    const check = result.checks.find((c) => c.id === "instagram_business_account");
    assert.equal(check?.status, "error");
    assert.match(check?.action ?? "", /Contas vinculadas/);
  });

  it("conta pessoal bloqueia publicação", async () => {
    routes.push(
      (url) => (url.includes("/me?fields=id,name") ? routeMe() : undefined),
      (url) => (url.includes("/debug_token") ? routeDebugToken(["instagram_basic", "instagram_content_publish"]) : undefined),
      (url) => (url.includes("/me/accounts") ? routeAccounts([{ id: "pg_1", name: "AI Evolui", ig: { id: "ig_1", username: "aievolui" } }]) : undefined),
      (url) => (url.includes("/ig_1?") ? { status: 200, body: { id: "ig_1", account_type: "PERSONAL" } } : undefined),
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.canPublish, false);
    assert.equal(result.checks.find((c) => c.id === "account_type")?.status, "error");
  });

  it("token perto de expirar gera warning, não bloqueio", async () => {
    routes.push(
      (url) => (url.includes("/me?fields=id,name") ? routeMe() : undefined),
      (url) => (url.includes("/debug_token") ? routeDebugToken(["instagram_basic", "instagram_content_publish"], 3) : undefined),
      (url) => (url.includes("/me/accounts") ? routeAccounts([{ id: "pg_1", name: "AI Evolui", ig: { id: "ig_1", username: "aievolui" } }]) : undefined),
      (url) => (url.includes("/ig_1?") ? { status: 200, body: { id: "ig_1", account_type: "BUSINESS" } } : undefined),
    );
    const result = await diagnoseInstagramConnection(creds);
    assert.equal(result.checks.find((c) => c.id === "token_expiry")?.status, "warning");
    assert.equal(result.canPublish, true);
  });
});
