/**
 * Panorama de saúde do perfil (`HealthProfile.healthPanorama`) — merge seguro.
 *
 * O panorama é uma lista de blocos texto (sínteses geradas por intake, chat,
 * gerenciador e correções do paciente). Antes cada escritor fazia
 * `[novo, existente].join("\n\n").slice(0, 6000)` — o que:
 *   1. duplicava o mesmo bloco a cada rodada do gerenciador;
 *   2. cortava no meio de um bloco (frase "fatiada" no fim do texto);
 *   3. deixava o bloco mais ANTIGO acima do mais novo quando o `slice` era
 *      aplicado em ordem inversa.
 *
 * Regras desta função (pura, testável):
 *  - blocos = separados por linha em branco (`\n\n`);
 *  - dedupe por chave normalizada (trim + espaços colapsados + minúsculas);
 *  - o bloco mais recente vence e vai para o TOPO;
 *  - entram quantos blocos couberem no teto (`maxChars`), nunca cortando um
 *    bloco ao meio — se o primeiro bloco sozinho exceder o teto, ele é o único
 *    que passa truncado;
 *  - dentro de um bloco, linhas repetidas consecutivas são colapsadas.
 */

export const HEALTH_PANORAMA_MAX_CHARS = 6_000;

/** Normaliza um bloco para comparação (sem alterar o texto exibido). */
function blockKey(block: string): string {
  return block
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Limpa um bloco: trim + colapsa linhas repetidas consecutivas. */
function cleanBlock(block: string): string {
  const lines = block
    .trim()
    .split("\n")
    .map((line) => line.trimEnd());
  const deduped: string[] = [];
  for (const line of lines) {
    if (line.trim() && deduped.length > 0 && deduped[deduped.length - 1] === line) {
      continue;
    }
    deduped.push(line);
  }
  return deduped.join("\n").trim();
}

function splitBlocks(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\n{2,}/)
    .map(cleanBlock)
    .filter((block) => block.length > 0);
}

export function mergeHealthPanorama(
  existing: string | null | undefined,
  incoming: string | null | undefined,
  maxChars: number = HEALTH_PANORAMA_MAX_CHARS,
): string {
  const incomingBlocks = splitBlocks(incoming);
  const existingBlocks = splitBlocks(existing);

  // Incoming tem prioridade e fica no topo; blocos antigos repetidos saem.
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const block of incomingBlocks) {
    const key = blockKey(block);
    if (seen.has(key)) continue;
    seen.add(key);
    ordered.push(block);
  }
  for (const block of existingBlocks) {
    const key = blockKey(block);
    if (seen.has(key)) continue;
    seen.add(key);
    ordered.push(block);
  }

  // Monta até o teto respeitando blocos inteiros.
  const kept: string[] = [];
  let used = 0;
  for (const block of ordered) {
    const addition = (kept.length > 0 ? 2 : 0) + block.length;
    if (used + addition > maxChars) {
      if (kept.length === 0) {
        // Bloco único maior que o teto: trunca só ele (nunca fica vazio).
        kept.push(block.slice(0, maxChars));
      }
      break;
    }
    kept.push(block);
    used += addition;
  }

  return kept.join("\n\n");
}
