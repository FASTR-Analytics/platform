// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// The page check against the editor: for each document, the pages the editor
// shows once it has rendered every block, beside the page check's (the
// paginator a host's assistant lays a body out with), three ways:
//
//   rules   rules: "editor": the editor's rules on print's measures, forced
//   layout  the editor's own layout handed in and forced (as the PDF is)
//   print   Paged.js's own breaks
//
// `rules` and `layout` must give the editor's pages; `print` is shown for
// what it differs by (it moves a paragraph whole where the editor runs it on,
// and fills a page to the pixel). The editor's pages when the document opens
// must also be its pages after every block has been scrolled into view.
//
//   cd playground && npm run dev          (leave it running)
//   node ../harness/browser/page_check.mjs [baseUrl] [file.md | file.json ...]
//
// With no files: every fixture under tests/fixtures. A .json file is
// { body, theme?, look?, figureSizes? } (figureSizes: id -> [width, height]
// of the figure's raster; 1920 x 1043 otherwise). Exits 1 when a document's
// `rules` or `layout` pages are not the editor's, or the editor's pages
// change as it renders. Needs a Chrome:
// CHROME_PATH, or a browser Playwright has already downloaded.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(
  path.resolve(here, "..", "..", "playground", "package.json"),
);
const { chromium } = require("playwright-core");

const args = process.argv.slice(2);
const base = args[0]?.startsWith("http")
  ? args.shift()
  : "http://localhost:3210/";
const fixtures = path.resolve(here, "..", "..", "tests", "fixtures");
const files = args.length > 0
  ? args
  : fs.readdirSync(fixtures).filter((f) => f.endsWith(".md")).sort().map((f) =>
    path.join(fixtures, f)
  );

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(process.env.HOME ?? "", ".cache", "ms-playwright");
  if (!fs.existsSync(cache)) return undefined;
  for (const dir of fs.readdirSync(cache).sort().reverse()) {
    for (
      const rel of [
        "chrome-headless-shell-linux64/chrome-headless-shell",
        "chrome-linux64/chrome",
        "chrome-linux/chrome",
      ]
    ) {
      const p = path.join(cache, dir, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

function documentOf(file) {
  if (!file.endsWith(".json")) {
    return { body: fs.readFileSync(file, "utf8"), theme: "default" };
  }
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  return { theme: "default", ...d };
}

const browser = await chromium.launch({
  executablePath: chromePath(),
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});
let failed = 0;
for (const file of files) {
  const doc = documentOf(file);
  const page = await browser.newPage({
    viewport: { width: 1500, height: 1000 },
  });
  await page.goto(`${base}?figs`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__forge !== undefined);
  // A host with a CSS reset (Tailwind's preflight) collapses table borders,
  // as print does; the bare playground does not, and its editor tables stand
  // 2px a row taller than print's.
  await page.addStyleTag({
    content: "table { border-collapse: collapse; border-spacing: 0; }",
  });
  await page.evaluate((d) => {
    window.__figSizes = d.figureSizes ?? {};
    window.__setSettings({
      theme: d.theme,
      ...(d.look ? { look: d.look } : {}),
    });
    window.__setBody(d.body);
  }, doc);
  // The editor's layout of this body, once it has stood still.
  const settled = async () => {
    let last;
    let since = Date.now();
    const started = Date.now();
    for (;;) {
      const key = await page.evaluate(() => {
        const l = window.__forge.getPageLayout();
        return l === undefined || l.body !== window.__body()
          ? undefined
          : JSON.stringify([l.pageStarts, l.paraSplits]);
      });
      if (key !== last) {
        last = key;
        since = Date.now();
      }
      if (key !== undefined && Date.now() - since > 1500) return key;
      if (Date.now() - started > 30000) return key;
      await page.waitForTimeout(100);
    }
  };
  await page.waitForTimeout(1500);
  const atOpen = await settled();
  // Every block rendered once: the editor's measures are then its own.
  await page.evaluate(async () => {
    const sc = document.querySelector(".cm-scroller");
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < sc.scrollHeight; y += 500) {
        sc.scrollTop = y;
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    sc.scrollTop = 0;
  });
  const rendered = await settled();
  const check = (opts) => page.evaluate((o) => window.__pageCheck(o), opts);
  const pagesOf = (r) =>
    r.result === undefined
      ? "none"
      : r.result.pages.map((p) => `${p.firstLine ?? "-"}:${p.contentHeight}`)
        .join(" ");
  const layout = await check({ useLayout: true });
  const rules = await check({ rules: "editor" });
  const print = await check({ rules: "print" });
  // The editor's pages at open must be its pages once every block has been
  // rendered: a PDF exported before a scroll prints the first.
  const ok = layout.source === "layout" && rules.source === "editor-rules" &&
    pagesOf(rules) === pagesOf(layout) && atOpen === rendered;
  if (!ok) failed++;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${path.basename(file)}: editor ${
      layout.result?.total ?? 0
    } pages, rules ${rules.result?.total ?? 0}, print ${
      print.result?.total ?? 0
    }${pagesOf(print) === pagesOf(layout) ? "" : " (print differs)"}${
      atOpen === rendered ? "" : " (the editor's pages changed as it rendered)"
    }`,
  );
  if (!ok) {
    console.log(
      `     editor ${pagesOf(layout)}\n     rules  ${pagesOf(rules)}`,
    );
  }
  await page.close();
}
await browser.close();
process.exit(failed > 0 ? 1 : 0);
