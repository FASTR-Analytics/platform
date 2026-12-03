// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// A theme's width fits (the geometry rule at FASTR_THEME_SPECS): how much
// wider than the default theme's its headings (headingFit) and restyled text
// roles (textFit) set, and the body tracking that sets its body face to the
// default theme's width (bodyTracking), measured in headless Chrome on the
// theme's own sheet with its web fonts loaded.
//
//   CHROME_PATH=... deno run -A -c deno.json report-forge/harness/theme_fit.ts
//   ... theme_fit.ts --looks [--write]   (every look on every skin theme)
//
// The corpus is real report text: every heading in tests/fixtures and the
// page templates' examples, and their paragraphs, set on one unwrapped line
// in each role through the real renderer. A theme is measured WITH its
// current numbers applied, so what it prints is the current number corrected
// by what is left over: width is linear in size and in tracking, so a run on
// fitted themes prints their numbers back, which is the check that the ones in
// report_fastr_themes.ts are current. Roles inherit the body tracking, so after
// changing a theme's bodyTracking run it again.

import { dirname, fromFileUrl, join } from "@std/path";
import {
  buildFastrReportCss,
  FASTR_HEADING_TAGS,
  FASTR_PAGE_TEMPLATES,
  FASTR_REPORT_THEMES,
  FASTR_TEXT_ROLES,
  fastrHeadingFit,
  type FastrTextRole,
  fastrTextFit,
  type FastrLook,
  type FastrLookFit,
  fastrLookFitKey,
  fastrLookMatrix,
  fastrResolveThemeTokens,
  fastrThemeHasOwnGeometry,
  type FastrThemeTokens,
  fastrThemeTokens,
  renderFastrMarkdownToHtml,
  wrapReportDocument,
} from "../engine/mod.ts";
import { launchChrome } from "../server/paged_chrome.ts";

const chromePath = Deno.env.get("CHROME_PATH");
if (!chromePath) {
  console.error("CHROME_PATH must name a Chrome or chrome-headless-shell");
  Deno.exit(2);
}

const here = dirname(fromFileUrl(import.meta.url));
const fixtures = join(here, "..", "tests", "fixtures");
const sources: string[] = FASTR_PAGE_TEMPLATES.map((t) => t.example);
for (const f of Deno.readDirSync(fixtures)) {
  if (f.name.endsWith(".md")) {
    sources.push(Deno.readTextFileSync(join(fixtures, f.name)));
  }
}
const lines = sources.flatMap((s) => s.split("\n"));
const headings = [
  ...new Set(
    lines.map((l) => /^#{1,6}\s+(.+?)\s*$/.exec(l)?.[1])
      .filter((h): h is string => h !== undefined && h.length > 2),
  ),
];
// Prose without markup: a role's sample is plain words.
const prose = [
  ...new Set(
    lines.filter((l) => /^[A-Z][^:|#!*[\]{}<>`]{60,}$/.test(l.trim()))
      .map((l) => l.trim()),
  ),
].slice(0, 60);
// Attribute text goes in quotes: none of the samples may carry one.
const attr = (t: string) => t.replace(/"/g, "");

// One body per role and the body text itself: each sample is its own element.
const ROLE_SELECTOR: Record<FastrTextRole | "body", string> = {
  body: "body > p",
  caption: ".fm-figure__caption",
  "callout-title": ".fm-callout__title",
  "card-title": ".fm-card__title",
  "stat-value": ".fm-stat__value",
  "stat-label": ".fm-stat__label",
  kicker: ".fm-kicker",
  th: "thead th",
  quote: ".fm-quote > p",
  cite: ".fm-quote__cite",
};
const values = ["90%", "1.5%", "73%", "98%", "12,480", "+7pp", "0.62", "4 of 6"];
const markdown = [
  ...prose.map((p) => p),
  ...prose.map((p, i) => `![${attr(p)}](image:sample${i})`),
  ...prose.map((p) => `:::callout{kind=note title="${attr(p)}"}\nx\n:::`),
  ...headings.map((h) => `:::card{title="${attr(h)}"}\nx\n:::`),
  ...values.map((v) => `:::stat{value="${v}" label="x"}`),
  ...prose.map((p) => `:::stat{value="1" label="${attr(p)}"}`),
  ...headings.map((h) => `:::band{kicker="${attr(h)}"}\nx\n:::`),
  ...headings.map((h) => `| ${h} |\n|---|\n| x |`),
  ...prose.map((p) => `:::quote{cite="${attr(p)}"}\n${p}\n:::`),
].join("\n\n");
const roleHtml = renderFastrMarkdownToHtml(markdown, { lineAnchors: false });
const escape = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const headingHtml = FASTR_HEADING_TAGS.map((tag) =>
  headings.map((h) => `<${tag} data-fit="${tag}">${escape(h)}</${tag}>`).join(
    "",
  )
).join("");
// Every sample on one line, measured as its text run (a Range), whatever box
// the role draws around it.
const NOWRAP = `<style>[data-fit], ${
  Object.values(ROLE_SELECTOR).join(", ")
} { white-space: nowrap !important; }</style>`;

type Measured = { width: number; chars: number; fontPx: number };

// `--looks`: measure every look (report_fastr_looks.ts) on every skin theme
// instead of the themes themselves; `--write` then rewrites
// engine/report_fastr_look_fits.ts with the numbers. A look is measured with
// its current fits applied, exactly as a theme is, so a second run prints
// (and writes) the same numbers: that is the check the table is current.
// Roles inherit the body tracking as an absolute length (letter-spacing in
// em is computed where it is declared), so a role's width is not exactly
// inverse to its fit and each pass only closes most of the gap: after adding
// a pair, run --looks --write until two passes agree (about five; every fit
// settles within 0.2%). Broadsheet's table headers never quite settle: its
// small caps are synthesized for faces without real ones, which steps with
// the size, so they wobble a few percent pass to pass.
const LOOKS = Deno.args.includes("--looks");
const WRITE = Deno.args.includes("--write");
// Pages measured at once.
const CONCURRENCY = 6;

const selectors: Record<string, string> = { ...ROLE_SELECTOR };
for (const tag of FASTR_HEADING_TAGS) {
  selectors[tag] = `[data-fit="${tag}"]`;
}

type Job = { label: string; css: string };

async function measure(
  browser: Awaited<ReturnType<typeof launchChrome>>,
  job: Job,
): Promise<Record<string, Measured>> {
  const html = wrapReportDocument({
    title: "fit",
    themeCss: job.css,
    bodyHtml: NOWRAP + headingHtml + roleHtml,
    documentClass: "",
    documentStyle: "",
  });
  const page = await browser.newPage();
  try {
    await page.setContent(html);
    // Every face the samples ask for, loaded: a fallback face measures a fit
    // for a font nobody sees.
    let loaded = false;
    for (let i = 0; i < 80 && !loaded; i++) {
      loaded = await page.evaluate(() => {
        const fams = new Set<string>();
        for (const e of Array.from(document.querySelectorAll("body *"))) {
          const cs = getComputedStyle(e);
          fams.add(`${cs.fontStyle} ${cs.fontWeight} 20px ${cs.fontFamily}`);
        }
        return Promise.all(Array.from(fams).map((f) => document.fonts.load(f)))
          .then((r) => r.every((x) => x.length > 0));
      });
      if (!loaded) await new Promise((r) => setTimeout(r, 250));
    }
    if (!loaded) throw new Error(`${job.label}: its fonts never loaded`);
    return await page.evaluate((sel: Record<string, string>) => {
      const out: Record<string, Measured> = {};
      for (const [key, s] of Object.entries(sel)) {
        let width = 0;
        let chars = 0;
        let fontPx = 0;
        for (const e of Array.from(document.querySelectorAll(s))) {
          const r = document.createRange();
          r.selectNodeContents(e);
          width += r.getBoundingClientRect().width;
          chars += (e.textContent ?? "").length;
          fontPx = parseFloat(getComputedStyle(e).fontSize);
        }
        out[key] = { width, chars, fontPx };
      }
      return out;
    }, { args: [selectors] });
  } finally {
    await page.close();
  }
}

// A theme on its own body is its own geometry: nothing to fit it to.
const skins = FASTR_REPORT_THEMES.filter((t) =>
  !fastrThemeHasOwnGeometry(fastrThemeTokens(t))
);
type Subject = { label: string; tokens: FastrThemeTokens; job: Job };
const subjects: Subject[] = [];
const themeCss = (theme: string, look?: FastrLook) =>
  buildFastrReportCss(theme, undefined, "", {
    omitPrintRules: true,
    look,
    measuringLook: true,
  });
const baseJob: Job = { label: "default", css: themeCss("default") };
if (LOOKS) {
  for (const theme of skins) {
    for (const look of fastrLookMatrix(theme)) {
      const label = fastrLookFitKey(theme, look) ?? theme;
      subjects.push({
        label,
        tokens: fastrResolveThemeTokens(theme, look, { measuring: true }),
        job: { label, css: themeCss(theme, look) },
      });
    }
  }
} else {
  for (const theme of skins) {
    subjects.push({
      label: theme,
      tokens: fastrThemeTokens(theme),
      job: { label: theme, css: themeCss(theme) },
    });
  }
}

const browser = await launchChrome(chromePath);
const measured: Record<string, Record<string, Measured>> = {};
try {
  measured["default"] = await measure(browser, baseJob);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < subjects.length) {
      const s = subjects[next++];
      measured[s.label] = await measure(browser, s.job);
      done++;
      if (LOOKS && done % 20 === 0) {
        console.error(`  measured ${done} / ${subjects.length}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
} finally {
  await browser.close();
}

const base = measured["default"];
const round = (n: number) => Number(n.toFixed(3));
console.log(`${headings.length} headings, ${prose.length} paragraphs`);
const fits: Record<string, FastrLookFit> = {};
for (const s of subjects) {
  const { tokens } = s;
  const m = measured[s.label];
  const ratio = (key: string) => m[key].width / base[key].width;
  const headingFit = FASTR_HEADING_TAGS.map((tag) =>
    round(fastrHeadingFit(tokens, tag) * ratio(tag))
  );
  const textFit = FASTR_TEXT_ROLES.map((r) =>
    round(fastrTextFit(tokens, r) * ratio(r))
  );
  // Tracking adds one letter-space per character: the shortfall in width,
  // spread over the characters, in the body's em.
  const b = m.body;
  const tracking = (Number.parseFloat(tokens.bodyTracking ?? "0") || 0) +
    (base.body.width - b.width) / (b.chars * b.fontPx);
  fits[s.label] = {
    headingFit: Object.fromEntries(
      FASTR_HEADING_TAGS.map((t, i) => [t, headingFit[i]]),
    ),
    textFit: Object.fromEntries(
      FASTR_TEXT_ROLES.map((r, i) => [r, textFit[i]]),
    ),
    bodyTracking: `${round(tracking)}em`,
  };
  console.log(`${s.label}:`);
  console.log(
    `    headingFit: { ${
      FASTR_HEADING_TAGS.map((t, i) => `${t}: ${headingFit[i]}`).join(", ")
    } },`,
  );
  console.log(
    `    textFit: { ${
      FASTR_TEXT_ROLES.map((r, i) => `"${r}": ${textFit[i]}`).join(", ")
    } },`,
  );
  console.log(`    bodyTracking: "${round(tracking)}em",`);
}

if (LOOKS && WRITE) {
  const out = join(here, "..", "engine", "report_fastr_look_fits.ts");
  const src = Deno.readTextFileSync(out);
  const head = src.slice(0, src.indexOf("export const FASTR_LOOK_FITS"));
  const entries = Object.keys(fits).sort().map((k) =>
    `  ${JSON.stringify(k)}: ${JSON.stringify(fits[k])},`
  ).join("\n");
  Deno.writeTextFileSync(
    out,
    `${head}export const FASTR_LOOK_FITS: Readonly<Record<string, FastrLookFit>> = {\n${entries}\n};\n`,
  );
  console.error(`wrote ${Object.keys(fits).length} fits to ${out}`);
}
