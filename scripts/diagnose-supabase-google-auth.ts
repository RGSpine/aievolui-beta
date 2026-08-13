/**
 * Diagnóstico do login/cadastro Google via Supabase Auth (erro 500 unexpected_failure).
 *
 * Uso:
 *   npx tsx scripts/diagnose-supabase-google-auth.ts
 *   npx tsx scripts/diagnose-supabase-google-auth.ts --probe-create    (cria e apaga um utilizador de teste)
 *   npx tsx scripts/diagnose-supabase-google-auth.ts --fix-provider    (reescreve client id/secret no Supabase)
 *
 * Opcional: definir SUPABASE_ACCESS_TOKEN (Personal Access Token) para ler e
 * corrigir a configuração de Auth do projeto pela Management API.
 */
import { loadEnvFromProjectRoot } from "./lib/load-env-cwd";
import { Client } from "pg";
import { GOOGLE_AUTH_TEST_EMAILS } from "@/lib/auth/google-auth-allowlist";

loadEnvFromProjectRoot();

const PROBE_CREATE = process.argv.includes("--probe-create");
const FIX_PROVIDER = process.argv.includes("--fix-provider");

function tail(value: string | undefined, size = 6): string {
  const v = value?.trim();
  if (!v) return "(ausente)";
  return v.length <= size ? "***" : `…${v.slice(-size)}`;
}

function projectRef(supabaseUrl: string | undefined): string | null {
  const match = supabaseUrl?.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i);
  return match?.[1] ?? null;
}

function section(title: string): void {
  console.log(`\n=== ${title} ===`);
}

async function checkEnv(): Promise<void> {
  section("Ambiente local (.env)");
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  console.log("SUPABASE_URL:       ", supabaseUrl ?? "(ausente)");
  console.log("project ref:        ", projectRef(supabaseUrl) ?? "(não identificado)");
  console.log("NEXT_PUBLIC_APP_URL:", process.env.NEXT_PUBLIC_APP_URL ?? "(ausente)");
  console.log("AUTH_GOOGLE_ID:     ", process.env.AUTH_GOOGLE_ID?.trim() || "(ausente)");
  console.log("AUTH_GOOGLE_SECRET: ", tail(process.env.AUTH_GOOGLE_SECRET));
  console.log("SERVICE_ROLE_KEY:   ", process.env.SUPABASE_SERVICE_ROLE_KEY ? "(definido)" : "(ausente)");
  console.log(
    "\nCallback esperado no Google Cloud:",
    `${supabaseUrl ?? "https://<ref>.supabase.co"}/auth/v1/callback`,
  );
}

async function checkDatabase(): Promise<void> {
  section("Postgres — objectos que podem quebrar o Auth");
  const url = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!url) {
    console.log("DIRECT_URL/DATABASE_URL ausentes — bloco ignorado.");
    return;
  }

  // `sslmode` na connection string faz o node-postgres ignorar a opção `ssl`,
  // e o certificado do pooler Supabase é self-signed.
  const parsed = new URL(url);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("pgbouncer");

  const client = new Client({
    connectionString: parsed.toString(),
    ssl: { rejectUnauthorized: false },
  });
  try {
    await client.connect();
  } catch (err) {
    console.log("Falha ao ligar ao Postgres:", err instanceof Error ? err.message : String(err));
    return;
  }

  try {
    const triggers = await client.query<{ table: string; trigger: string; fn: string }>(
      `select c.relname as table, t.tgname as trigger, p.proname as fn
         from pg_trigger t
         join pg_class c on c.oid = t.tgrelid
         join pg_namespace n on n.oid = c.relnamespace
         join pg_proc p on p.oid = t.tgfoid
        where n.nspname = 'auth' and not t.tgisinternal
        order by c.relname, t.tgname`,
    );
    console.log(`Triggers próprios no schema auth: ${triggers.rowCount}`);
    for (const row of triggers.rows) {
      console.log(`- auth.${row.table} → ${row.trigger} (${row.fn}())`);
    }
    if (triggers.rowCount) {
      console.log("  ⚠ Um trigger com erro aqui produz exactamente 'unexpected_failure' no callback.");
    }

    const counts = await client.query<{ users: string; identities: string; google: string }>(
      `select
         (select count(*) from auth.users) as users,
         (select count(*) from auth.identities) as identities,
         (select count(*) from auth.identities where provider = 'google') as google`,
    );
    const c = counts.rows[0];
    console.log(`\nauth.users=${c.users} auth.identities=${c.identities} (google=${c.google})`);

    const recent = await client.query<{ email: string; provider: string; created_at: string }>(
      `select u.email,
              coalesce(u.raw_app_meta_data ->> 'provider', '?') as provider,
              u.created_at
         from auth.users u
        order by u.created_at desc
        limit 10`,
    );
    console.log("\nÚltimos utilizadores em auth.users:");
    for (const row of recent.rows) {
      console.log(`- ${row.email} [${row.provider}] ${new Date(row.created_at).toISOString()}`);
    }

    const orphans = await client.query<{ email: string }>(
      `select u.email
         from auth.users u
         left join auth.identities i on i.user_id = u.id
        where i.id is null
        limit 10`,
    );
    if (orphans.rowCount) {
      console.log("\n⚠ Utilizadores sem identity (cadastro interrompido a meio):");
      for (const row of orphans.rows) console.log(`- ${row.email}`);
    }

    const testers = await client.query<{
      email: string;
      provider: string;
      confirmed: string | null;
      providers: string;
    }>(
      `select u.email,
              coalesce(u.raw_app_meta_data ->> 'provider', '?') as provider,
              u.email_confirmed_at::text as confirmed,
              coalesce(string_agg(i.provider, ','), '(nenhuma)') as providers
         from auth.users u
         left join auth.identities i on i.user_id = u.id
        where u.email = any($1::text[])
        group by u.email, u.raw_app_meta_data, u.email_confirmed_at`,
      [[...GOOGLE_AUTH_TEST_EMAILS]],
    );
    console.log("\nContas de teste do Google:");
    if (!testers.rowCount) {
      console.log("- nenhuma das contas de teste existe em auth.users");
    }
    for (const row of testers.rows) {
      console.log(
        `- ${row.email} provider=${row.provider} identities=[${row.providers}] confirmado=${row.confirmed ?? "não"}`,
      );
    }

    const flows = await client.query<{ method: string; provider: string; created: string; n: string }>(
      `select authentication_method as method,
              provider_type as provider,
              max(created_at)::text as created,
              count(*)::text as n
         from auth.flow_state
        group by authentication_method, provider_type`,
    );
    console.log(`\nauth.flow_state (PKCE): ${flows.rowCount} combinações`);
    for (const row of flows.rows) {
      console.log(`- ${row.provider}/${row.method}: ${row.n} registos, último ${row.created}`);
    }

    const hooks = await client.query<{ name: string }>(
      `select routine_name as name
         from information_schema.routines
        where routine_schema = 'public'
          and routine_definition ilike '%auth.users%'`,
    );
    if (hooks.rowCount) {
      console.log("\nFunções em public que tocam auth.users:");
      for (const row of hooks.rows) console.log(`- ${row.name}()`);
    }
  } catch (err) {
    console.log("Erro nas consultas:", err instanceof Error ? err.message : String(err));
  } finally {
    await client.end();
  }
}

async function checkAuthApi(): Promise<void> {
  section("Auth API (service role)");
  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceKey) {
    console.log("SUPABASE_URL/SERVICE_ROLE_KEY ausentes — bloco ignorado.");
    return;
  }

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };

  const health = await fetch(`${supabaseUrl}/auth/v1/health`, { headers });
  console.log("GET /auth/v1/health →", health.status, (await health.text()).slice(0, 200));

  const settings = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers });
  const settingsBody = (await settings.json().catch(() => null)) as
    | { external?: Record<string, boolean>; disable_signup?: boolean }
    | null;
  console.log("GET /auth/v1/settings →", settings.status);
  if (settingsBody) {
    console.log("  google habilitado:", settingsBody.external?.google ?? "?");
    console.log("  disable_signup:   ", settingsBody.disable_signup ?? "?");
  }

  if (!PROBE_CREATE) {
    console.log("\n(use --probe-create para testar a escrita em auth.users)");
    return;
  }

  const email = `diagnostico+${Date.now()}@aievolui.com.br`;
  const created = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: `Diag-${Date.now()}!`, email_confirm: true }),
  });
  const createdBody = (await created.json().catch(() => null)) as { id?: string } | null;
  console.log(`\nPOST /auth/v1/admin/users → ${created.status}`, JSON.stringify(createdBody).slice(0, 300));

  if (created.status >= 500) {
    console.log("  ⚠ Escrita em auth.users falha até pela API admin → problema de base/trigger, não do Google.");
    return;
  }

  if (createdBody?.id) {
    const removed = await fetch(`${supabaseUrl}/auth/v1/admin/users/${createdBody.id}`, {
      method: "DELETE",
      headers,
    });
    console.log("DELETE utilizador de teste →", removed.status);
  }
}

/**
 * Valida o par client_id/client_secret contra o Google trocando um código propositadamente
 * inválido: `invalid_client` denuncia credencial errada, `invalid_grant` confirma que o par
 * é aceite (só o código é que não presta).
 */
async function checkGoogleCredentials(): Promise<void> {
  section("Credenciais Google (teste directo no endpoint de token)");
  const clientId = process.env.AUTH_GOOGLE_ID?.trim();
  const clientSecret = process.env.AUTH_GOOGLE_SECRET?.trim();
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  if (!clientId || !clientSecret) {
    console.log("AUTH_GOOGLE_ID/SECRET ausentes — bloco ignorado.");
    return;
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code: "codigo-invalido-de-diagnostico",
      grant_type: "authorization_code",
      redirect_uri: `${supabaseUrl}/auth/v1/callback`,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
  console.log(`HTTP ${res.status} → ${body.error ?? "?"} (${body.error_description ?? ""})`);

  if (body.error === "invalid_grant") {
    console.log("✅ Par client_id + client_secret VÁLIDO (só o código é falso, como esperado).");
  } else if (body.error === "invalid_client" || body.error === "unauthorized_client") {
    console.log("❌ Client secret INVÁLIDO para este client_id — gere um novo no Google Cloud.");
  } else {
    console.log("Resposta inesperada — verificar manualmente.");
  }
}

async function checkManagementApi(): Promise<void> {
  section("Management API (config de Auth)");
  const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
  const ref = projectRef(process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!token || !ref) {
    console.log(
      "SUPABASE_ACCESS_TOKEN ausente. Gere em https://supabase.com/dashboard/account/tokens",
      "\ne adicione ao .env para ler/corrigir a config do provider por aqui.",
    );
    return;
  }

  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    console.log("Falha:", res.status, (await res.text()).slice(0, 300));
    return;
  }

  const cfg = (await res.json()) as Record<string, unknown>;
  const keys = [
    "site_url",
    "uri_allow_list",
    "disable_signup",
    "external_google_enabled",
    "external_google_client_id",
    "external_google_secret",
    "external_google_skip_nonce_check",
  ];
  for (const key of keys) {
    const value = cfg[key];
    console.log(`${key}:`, key.includes("secret") ? tail(String(value ?? "")) : value);
  }

  const siteUrl = String(cfg.site_url ?? "");
  if (siteUrl !== siteUrl.trim()) {
    console.log(
      "\n⚠ site_url tem espaços no início/fim:",
      JSON.stringify(siteUrl),
      "— isso quebra OAuth/redirects. Corrija via --fix-provider ou painel.",
    );
  }

  const localId = process.env.AUTH_GOOGLE_ID?.trim();
  const localSecret = process.env.AUTH_GOOGLE_SECRET?.trim();
  const remoteId = String(cfg.external_google_client_id ?? "");
  const remoteSecret = String(cfg.external_google_secret ?? "");
  // A Management API devolve hash hex do secret (não o GOCSPX-… em claro).
  const remoteSecretIsHash = /^[0-9a-f]{32,}$/i.test(remoteSecret);

  if (localId && remoteId && !remoteId.split(",").map((v) => v.trim()).includes(localId)) {
    console.log("\n⚠ Client ID do .env NÃO consta na lista do Supabase.");
  }
  if (remoteSecretIsHash) {
    console.log(
      "Nota: external_google_secret na API é um hash (não dá para comparar com o .env).",
      "Fonte de verdade em claro: AUTH_GOOGLE_SECRET no .env + campo no painel Providers.",
    );
  } else if (localSecret && remoteSecret && remoteSecret !== localSecret) {
    console.log("⚠ Client secret do Supabase DIFERENTE do .env (que já foi validado no Google).");
  }

  if (!FIX_PROVIDER) {
    console.log("\n(use --fix-provider para gravar o client id/secret do .env no Supabase)");
    return;
  }

  if (!localId || !localSecret) {
    console.log("\nNão é possível corrigir: AUTH_GOOGLE_ID/SECRET ausentes no .env.");
    return;
  }

  // O app anexa `?next=…&intent=…` ao redirect, então a entrada exacta de localhost
  // não casa com a allow list — é preciso o glob.
  const allowList = String(cfg.uri_allow_list ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const localhostGlob = "http://localhost:3000/**";
  const nextAllowList = allowList.includes(localhostGlob)
    ? allowList
    : [...allowList, localhostGlob];

  const patch = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      external_google_enabled: true,
      external_google_client_id: localId,
      external_google_secret: localSecret,
      uri_allow_list: nextAllowList.join(","),
      site_url: String(cfg.site_url ?? "https://www.aievolui.com.br").trim() || "https://www.aievolui.com.br",
    }),
  });
  console.log(
    `\nPATCH config/auth → ${patch.status}`,
    patch.ok ? "provider Google actualizado." : (await patch.text()).slice(0, 300),
  );
}

async function main() {
  await checkEnv();
  await checkDatabase();
  await checkAuthApi();
  await checkGoogleCredentials();
  await checkManagementApi();
  console.log("\nConcluído.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
