/**
 * Diagnóstico da conexão Instagram ↔ Meta Graph API.
 *
 * Objetivo: transformar "não sei se dá para publicar" em um veredito claro,
 * **antes** de escrever qualquer código de publicação.
 *
 * Só faz GETs de leitura na Graph API. Nunca cria container, nunca publica,
 * nunca renova token. Se não houver env configurada, devolve `configured: false`
 * em vez de lançar — a tela mostra o passo a passo para configurar.
 */

const GRAPH_VERSION = "v23.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const TIMEOUT_MS = 12_000;

export interface MetaCredentials {
  accessToken: string;
  appSecret?: string;
}

export type DiagnosticCheckStatus = "ok" | "warning" | "error" | "skipped";

export interface DiagnosticCheck {
  /** Identificador estável (usado pela UI e por testes). */
  id:
    | "credentials"
    | "token_valid"
    | "token_expiry"
    | "pages_available"
    | "instagram_business_account"
    | "account_type"
    | "publish_permission";
  status: DiagnosticCheckStatus;
  /** Título curto e legível. */
  title: string;
  /** Detalhe do que foi encontrado. */
  detail: string;
  /** O que o humano deve fazer quando `status !== ok`. */
  action?: string;
}

export interface DiagnosticPage {
  id: string;
  name: string;
  /** `null` = a Página não tem conta do Instagram vinculada. */
  instagramUserId: string | null;
  instagramUsername: string | null;
}

export interface DiagnosticResult {
  configured: boolean;
  /** Veredito final: pode publicar por API agora? */
  canPublish: boolean;
  checks: DiagnosticCheck[];
  pages: DiagnosticPage[];
  /** Erro de rede/HTTP, quando houver. */
  transportError: string | null;
  checkedAt: string;
}

type GraphError = {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
};

type GraphEnvelope<T> = T & { error?: GraphError };

/** Lê as credenciais do ambiente. Nunca loga o valor do token. */
export function readMetaCredentials(
  env: NodeJS.ProcessEnv = process.env,
): MetaCredentials | null {
  const accessToken = env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!accessToken) return null;
  const appSecret = env.META_APP_SECRET?.trim();
  return { accessToken, ...(appSecret ? { appSecret } : {}) };
}

async function graphGet<T>(
  path: string,
  accessToken: string,
): Promise<{ ok: true; data: T } | { ok: false; error: GraphError; status: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const url = `${GRAPH_BASE}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as GraphEnvelope<T>;
    if (!res.ok || json.error) {
      return {
        ok: false,
        status: res.status,
        error: json.error ?? { message: `HTTP ${res.status}` },
      };
    }
    return { ok: true, data: json };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "A Meta não respondeu no tempo esperado."
        : err instanceof Error
          ? err.message
          : "Falha de rede.";
    return { ok: false, status: 0, error: { message } };
  } finally {
    clearTimeout(timer);
  }
}

/** Interpreta o erro da Meta em ação concreta para o dono. */
function explainGraphError(error: GraphError): string {
  const code = error.code;
  if (code === 190) {
    return "Token inválido ou expirado. Gere um novo token de longa duração no app da Meta.";
  }
  if (code === 200 || code === 10) {
    return "O token não tem permissão para esta ação. Verifique se o app tem as permissões de Instagram e se você é admin da Página.";
  }
  if (code === 100) {
    return "Parâmetro inválido — normalmente significa que o ID informado não pertence a você ou o token não enxerga esse recurso.";
  }
  return error.message ?? "Erro desconhecido da Graph API.";
}

type MeAccountsResponse = {
  data?: Array<{
    id: string;
    name: string;
    access_token?: string;
    instagram_business_account?: { id: string; username?: string };
  }>;
};

type IgAccountResponse = {
  id?: string;
  username?: string;
  account_type?: string;
};

/**
 * Executa todos os checks. Sequencial de propósito: cada passo depende do
 * anterior, e um erro cedo evita queimar chamadas no rate limit da Meta.
 */
export async function diagnoseInstagramConnection(
  credentials: MetaCredentials | null = readMetaCredentials(),
  now: Date = new Date(),
): Promise<DiagnosticResult> {
  const checkedAt = now.toISOString();
  const checks: DiagnosticCheck[] = [];
  const pages: DiagnosticPage[] = [];

  if (!credentials) {
    return {
      configured: false,
      canPublish: false,
      checkedAt,
      pages,
      transportError: null,
      checks: [
        {
          id: "credentials",
          status: "error",
          title: "Credenciais ausentes",
          detail:
            "Nenhum token configurado. O servidor não recebeu INSTAGRAM_ACCESS_TOKEN.",
          action:
            "Crie o app na Meta, gere o token de longa duração e defina INSTAGRAM_ACCESS_TOKEN no .env (sem prefixo NEXT_PUBLIC_).",
        },
      ],
    };
  }

  checks.push({
    id: "credentials",
    status: "ok",
    title: "Credenciais encontradas",
    detail: credentials.appSecret
      ? "Token e App Secret configurados no servidor."
      : "Token configurado. App Secret ausente (só é necessário para renovar o token automaticamente).",
  });

  // 1. Token é válido? `GET /me` identifica o dono do token.
  const me = await graphGet<{ id?: string; name?: string }>("/me?fields=id,name", credentials.accessToken);
  if (!me.ok) {
    checks.push({
      id: "token_valid",
      status: "error",
      title: "Token inválido",
      detail: me.error.message ?? "A Graph API recusou o token.",
      action: explainGraphError(me.error),
    });
    return { configured: true, canPublish: false, checks, pages, transportError: me.status === 0 ? me.error.message ?? null : null, checkedAt };
  }

  checks.push({
    id: "token_valid",
    status: "ok",
    title: "Token válido",
    detail: `O token pertence a "${me.data.name ?? me.data.id ?? "usuário desconhecido"}".`,
  });

  // 2. Expiração — token curto (1h) é a causa nº 1 de "parou de funcionar".
  const debugToken = await graphGet<{
    data?: { expires_at?: number; is_valid?: boolean; scopes?: string[] };
  }>(`/debug_token?input_token=${encodeURIComponent(credentials.accessToken)}`, credentials.accessToken);

  if (debugToken.ok && debugToken.data.data) {
    const info = debugToken.data.data;
    const expiresAt = info.expires_at ?? 0;
    if (expiresAt === 0) {
      checks.push({
        id: "token_expiry",
        status: "ok",
        title: "Token sem expiração",
        detail: "O token não expira (token de app ou de Página).",
      });
    } else {
      const daysLeft = Math.floor((expiresAt * 1000 - now.getTime()) / 86_400_000);
      checks.push({
        id: "token_expiry",
        status: daysLeft <= 7 ? "warning" : "ok",
        title: daysLeft <= 0 ? "Token expirado" : `Token expira em ${daysLeft} dia(s)`,
        detail: `Expira em ${new Date(expiresAt * 1000).toLocaleString("pt-BR")}.`,
        action:
          daysLeft <= 7
            ? "Gere um token de longa duração (60 dias) ou configure a renovação automática."
            : undefined,
      });
    }

    const scopes = info.scopes ?? [];
    const hasPublishScope = scopes.some((s) => s.includes("instagram_content_publish"));
    checks.push({
      id: "publish_permission",
      status: hasPublishScope ? "ok" : "error",
      title: hasPublishScope
        ? "Permissão de publicação presente"
        : "Falta a permissão de publicação",
      detail: hasPublishScope
        ? "O token inclui instagram_content_publish."
        : `Permissões no token: ${scopes.length ? scopes.join(", ") : "nenhuma listada"}.`,
      action: hasPublishScope
        ? undefined
        : "Adicione instagram_content_publish ao app e gere um novo token.",
    });
  } else {
    checks.push({
      id: "token_expiry",
      status: "skipped",
      title: "Não foi possível ler a validade do token",
      detail: debugToken.ok ? "A Meta não devolveu os dados do token." : explainGraphError(debugToken.error),
      action: "Confirme se o token é de longa duração no Graph API Explorer.",
    });
  }

  // 3. Páginas do Facebook que o token enxerga — e o IG vinculado a cada uma.
  const accounts = await graphGet<MeAccountsResponse>(
    "/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=50",
    credentials.accessToken,
  );

  if (!accounts.ok) {
    checks.push({
      id: "pages_available",
      status: "error",
      title: "Não foi possível listar suas Páginas",
      detail: accounts.error.message ?? "A Graph API recusou a listagem.",
      action: explainGraphError(accounts.error),
    });
    return { configured: true, canPublish: false, checks, pages, transportError: null, checkedAt };
  }

  const accountRows = accounts.data.data ?? [];
  if (accountRows.length === 0) {
    checks.push({
      id: "pages_available",
      status: "error",
      title: "Nenhuma Página do Facebook encontrada",
      detail:
        "A conta do Instagram precisa estar vinculada a uma Página — e o token precisa ser de alguém que administra essa Página.",
      action:
        "Crie/atualize a Página da AI.Evolui e vincule o Instagram nas configurações da Página (Instagram → Contas vinculadas).",
    });
    return { configured: true, canPublish: false, checks, pages, transportError: null, checkedAt };
  }

  for (const row of accountRows) {
    pages.push({
      id: row.id,
      name: row.name,
      instagramUserId: row.instagram_business_account?.id ?? null,
      instagramUsername: row.instagram_business_account?.username ?? null,
    });
  }

  const pagesWithIg = pages.filter((p) => p.instagramUserId);
  checks.push({
    id: "pages_available",
    status: "ok",
    title: `${pages.length} Página(s) acessível(is)`,
    detail: pages.map((p) => p.name).join(", "),
  });

  if (pagesWithIg.length === 0) {
    checks.push({
      id: "instagram_business_account",
      status: "error",
      title: "Nenhum Instagram vinculado às suas Páginas",
      detail:
        "As Páginas encontradas não têm conta profissional do Instagram associada.",
      action:
        "Na Página do Facebook: Configurações → Contas vinculadas → Instagram → Conectar a conta @aievolui (ela precisa ser Business ou Creator).",
    });
    return { configured: true, canPublish: false, checks, pages, transportError: null, checkedAt };
  }

  checks.push({
    id: "instagram_business_account",
    status: "ok",
    title: "Instagram vinculado",
    detail: pagesWithIg
      .map((p) => `@${p.instagramUsername ?? p.instagramUserId} (Página: ${p.name})`)
      .join(" · "),
  });

  // 4. Tipo da conta — Business e Creator publicam; Personal não.
  const target = pagesWithIg[0];
  const igAccount = await graphGet<IgAccountResponse>(
    `/${target.instagramUserId}?fields=id,username,account_type`,
    credentials.accessToken,
  );

  const accountType = igAccount.ok ? (igAccount.data.account_type ?? "UNKNOWN") : "UNKNOWN";
  const typeOk = accountType === "BUSINESS" || accountType === "CREATOR";
  checks.push({
    id: "account_type",
    status: typeOk ? "ok" : "error",
    title: typeOk ? `Conta ${accountType}` : `Tipo de conta inválido (${accountType})`,
    detail: igAccount.ok
      ? `@${igAccount.data.username ?? target.instagramUsername ?? "?"} está como ${accountType}.`
      : explainGraphError(igAccount.error),
    action: typeOk
      ? undefined
      : "Converta a conta para Business ou Creator no app do Instagram (Configurações → Conta → Trocar tipo de conta).",
  });

  const canPublish =
    checks.every((c) => c.status !== "error") &&
    pagesWithIg.length > 0 &&
    typeOk;

  return {
    configured: true,
    canPublish,
    checks,
    pages,
    transportError: null,
    checkedAt,
  };
}
