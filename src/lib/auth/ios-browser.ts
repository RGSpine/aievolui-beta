/**
 * Detecção de ambientes WebKit / in-app no iOS que quebram cookies de sessão
 * (WhatsApp, Instagram, Facebook, LinkedIn, etc.).
 */

export function getBrowserUserAgent(ua?: string | null): string {
  if (typeof ua === "string") return ua;
  if (typeof navigator !== "undefined") return navigator.userAgent || "";
  return "";
}

/** iPhone / iPad / iPod (inclui iPadOS desktop UA). */
export function isAppleMobileDevice(ua?: string | null): boolean {
  const s = getBrowserUserAgent(ua);
  if (/iPhone|iPod|iPad/i.test(s)) return true;
  // iPadOS 13+ reporta Macintosh + touch
  if (typeof navigator !== "undefined" && /Macintosh/i.test(s) && navigator.maxTouchPoints > 1) {
    return true;
  }
  return false;
}

/**
 * App na tela de início do iOS (PWA). A UA traz AppleWebKit + Mobile e omite "Safari".
 * O Safari normal e o Chrome/Firefox/Edge do iPhone continuam com o token do browser.
 */
export function isIosHomeScreenUserAgent(ua?: string | null): boolean {
  const s = getBrowserUserAgent(ua);
  if (!/iPhone|iPod|iPad/i.test(s)) return false;
  if (!/AppleWebKit/i.test(s) || !/Mobile\//i.test(s)) return false;
  if (/Safari|CriOS|FxiOS|EdgiOS|OPiOS/i.test(s)) return false;
  return true;
}

/**
 * Navegador embutido (SFSafariViewController / WKWebView de apps).
 * Sessão Auth costuma falhar no redirect Login → Planos → Stripe.
 */
export function isInAppBrowser(ua?: string | null): boolean {
  const s = getBrowserUserAgent(ua);
  if (!s) return false;
  // Apps sociais / mensagens. O PWA da tela de início do iPhone NÃO entra aqui:
  // a UA dele é AppleWebKit + Mobile, sem "Safari" e sem token de app.
  if (
    /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Twitter|TikTok|BytedanceWebview|Snapchat|WhatsApp|MicroMessenger|GSA\/|DuckDuckGo/i.test(
      s,
    )
  ) {
    return true;
  }
  return false;
}

/** Safari iOS (não Chrome/Firefox/Edge no iPhone). */
export function isAppleMobileSafari(ua?: string | null): boolean {
  const s = getBrowserUserAgent(ua);
  if (!isAppleMobileDevice(s)) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS/i.test(s)) return false;
  return /Safari/i.test(s) || /AppleWebKit/i.test(s);
}

/**
 * Ambientes onde cookies de Server Action + location.assign falham com frequência.
 * Preferir login via Route Handler + aguardar sessão antes de navegar.
 */
export function needsSafariAuthHardening(ua?: string | null): boolean {
  return isInAppBrowser(ua) || isAppleMobileSafari(ua) || isAppleMobileDevice(ua);
}

export function openInSafariHintMessage(): string {
  if (isInAppBrowser()) {
    return "Você está no navegador do WhatsApp ou do Instagram. Abra o AI.Evolui pelo ícone na tela de início ou no Safari para entrar.";
  }
  return "No iPhone, entre pelo Safari ou pelo ícone do AI.Evolui na tela de início.";
}
