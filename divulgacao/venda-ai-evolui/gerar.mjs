/**
 * Regenera o PDF a partir de index.html.
 * No WSL, usa o Chrome do Windows. No Linux com Chrome instalado, defina CHROME_PATH.
 *
 *   node gerar.mjs
 *
 * Sem Chrome: abra index.html no navegador → Imprimir → Salvar como PDF
 * (papel A4, margens nenhuma, gráficos de fundo ligados).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);
const html = path.join(root, "index.html");
const pdf = path.join(root, "AI-Evolui-material-de-venda.pdf");

const candidates = [
  process.env.CHROME_PATH,
  "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const chrome = candidates.find((p) => existsSync(p));
if (!chrome) {
  console.error("Chrome não encontrado. Abra index.html e salve como PDF pelo navegador.");
  process.exit(1);
}

function fileUrl(filePath) {
  if (chrome.endsWith(".exe")) {
    const win = execFileSync("wslpath", ["-w", filePath], { encoding: "utf8" }).trim();
    return "file:///" + win.replace(/\\/g, "/");
  }
  return "file://" + filePath;
}

const result = spawnSync(
  chrome,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-pdf-header-footer",
    `--print-to-pdf=${chrome.endsWith(".exe") ? execFileSync("wslpath", ["-w", pdf], { encoding: "utf8" }).trim() : pdf}`,
    fileUrl(html),
  ],
  { stdio: "inherit" },
);

process.exit(result.status ?? 1);
