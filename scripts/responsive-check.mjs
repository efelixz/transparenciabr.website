/**
 * Matriz responsiva do Transparência BR.
 *
 * Uso:
 *   pnpm build
 *   NODE_ENV=development PORT=4173 node dist/server/node-build.mjs &
 *   PLAYWRIGHT_CORE_PATH=/tmp/responsive-harness/node_modules/playwright-core \
 *     node scripts/responsive-check.mjs http://127.0.0.1:4173
 *
 * Sem PLAYWRIGHT_CORE_PATH, tenta importar "playwright-core" do projeto.
 * Gera screenshots e relatorio.json em reports/responsive/<timestamp>/.
 * Verifica overflow horizontal, alvos de toque pequenos e erros de console.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const baseUrl = (process.argv[2] || "http://127.0.0.1:4173").replace(/\/$/, "");
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core"));
} catch {
  console.error("playwright-core não encontrado. Instale fora do repo e aponte PLAYWRIGHT_CORE_PATH.");
  process.exit(2);
}

export const VIEWPORTS = [
  [320, 568], [360, 800], [375, 667], [390, 844], [412, 915], [430, 932],
  [768, 1024], [820, 1180],
  [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080],
];

export const ROUTES = [
  ["home", "/"],
  ["explorar", "/explorar"],
  ["politicos", "/politicos"],
  ["votacoes", "/votacoes"],
  ["radar-regional", "/radar-regional"],
  ["economia", "/economia"],
  ["contratos", "/contratos?state=SP&city=S%C3%A3o%20Paulo"],
  ["escandalos", "/escandalos"],
  ["verificador", "/verificador"],
  ["login", "/login"],
  ["correcao", "/correcao"],
];

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join(process.cwd(), "reports", "responsive", stamp);
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const results = [];
for (const [width, height] of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 1024 });
  for (const [name, route] of ROUTES) {
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 200)); });
    let status = null;
    let error = null;
    try {
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
      status = response?.status() ?? null;
      await page.waitForTimeout(1200);
    } catch (e) {
      error = String(e?.message || e).slice(0, 300);
    }
    const metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const smallTargets = [...document.querySelectorAll("a, button, input, select, summary")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && (r.height < 40 || r.width < 24);
        }).length;
      return {
        innerWidth: window.innerWidth,
        scrollWidth: doc.scrollWidth,
        horizontalOverflow: doc.scrollWidth > window.innerWidth + 1,
        title: document.title,
        bodyTextLength: document.body?.innerText?.length || 0,
        smallTargets,
        invalidDateVisible: document.body?.innerText?.includes("Invalid Date") || false,
      };
    }).catch(() => null);
    const shot = `${name}-${width}x${height}.png`;
    await page.screenshot({ path: path.join(outDir, shot), fullPage: false }).catch(() => {});
    results.push({ route: name, path: route, viewport: `${width}x${height}`, status, error, ...metrics, consoleErrors: consoleErrors.slice(0, 5), screenshot: shot });
    await page.close();
  }
  await context.close();
}
await browser.close();

const summary = {
  baseUrl,
  generatedAt: new Date().toISOString(),
  viewports: VIEWPORTS.map(([w, h]) => `${w}x${h}`),
  routes: ROUTES.map(([name]) => name),
  total: results.length,
  horizontalOverflow: results.filter((r) => r.horizontalOverflow).length,
  invalidDate: results.filter((r) => r.invalidDateVisible).length,
  navigationErrors: results.filter((r) => r.error).length,
  results,
};
await writeFile(path.join(outDir, "relatorio.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ outDir, total: summary.total, horizontalOverflow: summary.horizontalOverflow, invalidDate: summary.invalidDate, navigationErrors: summary.navigationErrors }, null, 2));
const overflow = results.filter((r) => r.horizontalOverflow);
for (const r of overflow.slice(0, 30)) console.log(`OVERFLOW ${r.route} ${r.viewport} scrollWidth=${r.scrollWidth} innerWidth=${r.innerWidth}`);
