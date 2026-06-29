/**
 * Sensor: compatibilidade upload de áudio (CSP + Storage + RLS PostgREST).
 * Uso: npx tsx scripts/check-evolution-upload-readiness.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSupabaseAdminClient } from "@/lib/supabase-server";
import {
  DIRECT_UPLOADS_BUCKET,
  createDirectUploadSignedUrl,
} from "@/lib/uploads/direct-upload";

type Finding = { level: "ok" | "warn" | "fail"; code: string; detail: string };

const findings: Finding[] = [];

function add(level: Finding["level"], code: string, detail: string) {
  findings.push({ level, code, detail });
}

function extractCspConnectSrc(): string | null {
  const configPath = resolve(process.cwd(), "next.config.ts");
  const raw = readFileSync(configPath, "utf8");
  const match = raw.match(/connect-src\s+([^"]+)/);
  return match?.[1]?.trim() ?? null;
}

function supabaseHostFromEnv(): string | null {
  const url = process.env.SUPABASE_URL?.trim();
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function cspAllowsSupabaseUpload(connectSrc: string | null, host: string | null): boolean {
  if (!connectSrc || !host) return false;
  if (connectSrc.includes("https://*.supabase.co")) return true;
  if (connectSrc.includes(`https://${host}`)) return true;
  return false;
}

async function probeSignedPut(): Promise<void> {
  const probeUserId = "csp-probe-user";
  const signed = await createDirectUploadSignedUrl(probeUserId, {
    kind: "audio",
    contentType: "audio/webm",
    sizeBytes: 128,
  });
  if (!signed.ok) {
    add("fail", "STORAGE_SIGN", signed.error);
    return;
  }
  add("ok", "STORAGE_SIGN", `Signed URL gerada (bucket ${DIRECT_UPLOADS_BUCKET})`);

  const blob = new Blob([new Uint8Array(128)], { type: "audio/webm" });
  try {
    const res = await fetch(signed.data.signedUrl, {
      method: "PUT",
      headers: { "Content-Type": signed.data.contentType },
      body: blob,
    });
    if (!res.ok) {
      add(
        "fail",
        "STORAGE_PUT",
        `PUT na signed URL falhou HTTP ${res.status} — verifique bucket/policies Storage`,
      );
      return;
    }
    add("ok", "STORAGE_PUT", "PUT server-side na signed URL OK (Storage aceita upload)");

    const admin = createSupabaseAdminClient();
    await admin.storage.from(DIRECT_UPLOADS_BUCKET).remove([signed.data.path]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    add("fail", "STORAGE_PUT", `PUT na signed URL: ${msg}`);
  }
}

async function main() {
  console.log("==> Evolution upload readiness sensor\n");

  const host = supabaseHostFromEnv();
  const connectSrc = extractCspConnectSrc();

  if (!host) {
    add("fail", "ENV_SUPABASE_URL", "SUPABASE_URL ausente ou inválida");
  } else {
    add("ok", "ENV_SUPABASE_URL", `Host: ${host}`);
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    add("fail", "ENV_SERVICE_ROLE", "SUPABASE_SERVICE_ROLE_KEY ausente");
  } else {
    add("ok", "ENV_SERVICE_ROLE", "Service role presente");
  }

  if (cspAllowsSupabaseUpload(connectSrc, host)) {
    add("ok", "CSP_CONNECT_SRC", "connect-src inclui Supabase — browser pode PUT áudio");
  } else {
    add(
      "fail",
      "CSP_CONNECT_SRC",
      `connect-src NÃO inclui https://*.supabase.co (host ${host ?? "?"}). ` +
        "XHR/fetch do browser para signed URL será bloqueado → «Erro de rede ao enviar áudio».",
    );
  }

  const imgMatch = readFileSync(resolve(process.cwd(), "next.config.ts"), "utf8").match(
    /img-src\s+([^"']+)/,
  );
  const imgSrc = imgMatch?.[1] ?? "";
  if (imgSrc.includes("supabase.co")) {
    add(
      "warn",
      "CSP_IMG_VS_CONNECT",
      "img-src já permite Supabase, mas connect-src não — logos/exames em <img> funcionam; upload áudio não.",
    );
  }

  add(
    "ok",
    "RLS_POSTGREST_NOTE",
    "Migration 20260629120000 afeta tabelas Postgres (deny-all PostgREST), não o fluxo Prisma/sign server-side.",
  );

  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    await probeSignedPut();
  }

  const fails = findings.filter((f) => f.level === "fail");
  const warns = findings.filter((f) => f.level === "warn");

  for (const f of findings) {
    const icon = f.level === "ok" ? "✓" : f.level === "warn" ? "!" : "✗";
    console.log(`${icon} [${f.code}] ${f.detail}`);
  }

  console.log(`\n--- Resumo: ${findings.length - fails.length - warns.length} ok, ${warns.length} avisos, ${fails.length} falhas ---`);

  if (fails.length > 0) {
    console.log("\nCorreções sugeridas:");
    if (fails.some((f) => f.code === "CSP_CONNECT_SRC")) {
      console.log(
        "  1. Em next.config.ts, adicionar https://*.supabase.co em connect-src (upload áudio + logo fetch).",
      );
    }
    if (fails.some((f) => f.code.startsWith("STORAGE_"))) {
      console.log(
        "  2. Supabase Dashboard → Storage → bucket direct-uploads existe e service role gera signed URLs.",
      );
      console.log(
        "  3. Signed uploads não dependem de RLS Postgres; políticas storage.objects não devem bloquear token assinado.",
      );
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
