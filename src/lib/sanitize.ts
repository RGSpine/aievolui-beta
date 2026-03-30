/**
 * Sanitização de HTML/XSS — usada antes de salvar conteúdo gerado por usuário
 * ou retornado pela IA no banco de dados (defesa contra XSS armazenado).
 *
 * Usa isomorphic-dompurify para funcionar tanto no servidor (Node.js)
 * quanto no cliente (browser), sem depender do objeto `window`.
 */
import DOMPurify from "isomorphic-dompurify";

/**
 * Remove todas as tags HTML e atributos perigosos de uma string.
 * Configurado para manter apenas texto puro — adequado para campos clínicos
 * que não devem renderizar HTML (evoluções, diagnósticos, etc.).
 */
export function sanitizeText(input: string | null | undefined): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
}

/**
 * Permite um subconjunto seguro de tags de formatação (negrito, itálico,
 * parágrafos, listas) — para campos que aceitam Markdown renderizado.
 * Bloqueia scripts, iframes, event handlers e links externos.
 */
export function sanitizeRichText(input: string | null | undefined): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "p", "br", "ul", "ol", "li", "h1", "h2", "h3"],
    ALLOWED_ATTR: [],
    FORBID_SCRIPTS: true,
  });
}
