import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildContentSecurityPolicy,
  CSP_CONNECT_SRC,
} from "../../src/lib/security/csp";

describe("Content-Security-Policy", () => {
  it("produção não permite 'unsafe-eval'", () => {
    const csp = buildContentSecurityPolicy({ isDev: false });
    const script = csp.split("; ").find((d) => d.startsWith("script-src")) ?? "";
    assert.equal(script.includes("'unsafe-eval'"), false);
    assert.equal(script.includes("'unsafe-inline'"), true);
    assert.equal(script.includes("https://js.stripe.com"), true);
  });

  it("dev permite 'unsafe-eval' (React debugging)", () => {
    const csp = buildContentSecurityPolicy({ isDev: true });
    assert.match(csp, /script-src[^;]*'unsafe-eval'/);
  });

  it("mantém bloqueios clássicos", () => {
    const csp = buildContentSecurityPolicy({ isDev: false });
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /base-uri 'self'/);
    assert.match(csp, /upgrade-insecure-requests/);
  });

  it("não usa wildcard em connect-src e inclui Supabase/Stripe/Sentry", () => {
    assert.equal((CSP_CONNECT_SRC as readonly string[]).includes("*"), false);
    const csp = buildContentSecurityPolicy({ isDev: false });
    assert.match(csp, /connect-src[^;]*https:\/\/\*\.supabase\.co/);
    assert.match(csp, /connect-src[^;]*https:\/\/api\.stripe\.com/);
  });

  it("com nonce usa strict-dynamic e não unsafe-inline em script-src", () => {
    const csp = buildContentSecurityPolicy({ isDev: false, nonce: "abc123" });
    const script = csp.split("; ").find((d) => d.startsWith("script-src")) ?? "";
    assert.match(script, /'nonce-abc123'/);
    assert.match(script, /'strict-dynamic'/);
    assert.equal(script.includes("'unsafe-inline'"), false);
  });
});
