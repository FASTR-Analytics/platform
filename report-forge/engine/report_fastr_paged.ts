// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// FASTR Markdown → printed pages. The stylesheet and the in-document runner
// that lay a report out as PAGES with Paged.js, appended to the same
// standalone document the .html export builds (theme sheet, rasters, fonts).
//
// The same two strings run in two places, which is the whole point:
//   • the editor's hidden layout frame, whose result draws the page boxes
//     between the author's lines;
//   • the server's headless Chrome, which prints the laid-out pages to PDF.
// One paginator, so the editor and the PDF cannot disagree about where a page
// starts. The result is published on window[FASTR_PAGED_GLOBAL] as a
// FastrPagedResult, in source-line terms (every rendered block carries a
// data-line anchor), which is what the editor needs and what the tests assert.
//
// Design rules the sheet enforces (grilled 2026-09-08):
//   • No designed block ever splits while it fits on a page; a heading keeps
//     with what follows it; table header rows repeat; orphans/widows at 3.
//   • A block taller than a page splits at row/item/paragraph boundaries as a
//     last resort, and the result lists it so the editor can flag it.
//   • A cover with fill=page takes a whole page and bleeds to the paper edge
//     on all sides; any other cover is a band flush to the top of page 1
//     (544px tall at least, print's own height) and the report continues
//     below it on a page with the usual bottom margin and footer
//     (a named page with zero margins); bands bleed side to side.
//   • Footer: title left, "Page N of M" right, nothing on a cover page
//   • Designed blocks keep together (the atomic list below), callouts,
//     bands, quotes and steps among them; one taller than a page continues
//     at the boundaries its children allow
// =============================================================================

import {
  FASTR_FIGURE_RESERVE_PROBE_HTML,
  FASTR_FIGURE_RESERVE_SLACK_PX,
  FASTR_FIGURE_RESERVE_VAR,
  fastrFigureReserveProbeHtml,
  fastrFooterRuleCss,
  fastrFooterRuleGeometry,
  fastrFrameGeometry,
  fastrPageMarginPx,
  type FastrPageSetup,
  fastrSheetPx,
} from "./fastr_markdown_blocks.ts";
import { escapeReportHtml } from "./embeds.ts";
import { FASTR_OPENING_LEAD_BLOCKS } from "./fastr_markdown_pages.ts";
import {
  FASTR_TEMPLATE_FILL_JS,
  FASTR_TEMPLATE_OVERFLOW_JS,
  type FastrTemplateOverfull,
} from "./report_fastr_template_css.ts";

// window[FASTR_PAGED_GLOBAL] once the runner has finished (or failed).
export const FASTR_PAGED_GLOBAL = "__fmPaged";

// The visually hidden element carrying the running footer's title.
export const FASTR_PRINT_TITLE_CLASS = "fm-print-title";

// The named page a cover takes. Letters only: it becomes part of a class name
// (pagedjs_<name>_page) and an @page identifier.
const COVER_PAGE_NAME = "fmcover";

// Blocks that never split while they fit on a page. Exported so the runner,
// the tests and the editor agree on what "atomic" means. Callouts, bands,
// quotes and steps are NOT here (Nick, 2026-09-08, after a bulletin printed
// with pages half empty): they continue across pages at their natural
// seams, between paragraphs and between steps, the box drawn on both sides,
// so a long one no longer drags a page of white behind it.
export const FASTR_PAGED_ATOMIC_SELECTORS: readonly string[] = [
  // A paragraph moves whole as far as Paged.js is concerned. Left to split
  // one at its lines it disagreed with the editor about where (every page
  // that opened on the tail of a split paragraph stood taller in Edit than
  // in print: Nick, 2026-09-09). A paragraph runs on to the next page all
  // the same, where the EDITOR decided it does: the export names the row
  // (fastrParagraphSplitsCss) and the runner cuts the paragraph in two
  // there before Paged.js sees it, each part whole.
  "p",
  // Callouts, bands, quotes and steps once flowed across pages. A block
  // cut by a page reads as a mistake (its ground stops at the seam) and
  // would not pass in a ministry, so they keep whole too; one taller than
  // a page still continues, at the boundaries its children allow.
  ".fm-callout",
  ".fm-band",
  ".fm-quote",
  "blockquote",
  ".fm-steps",
  ".fm-card",
  ".fm-stat",
  ".fm-logos",
  ".fm-tiles",
  ".fm-columns",
  ".fm-cover",
  ".fm-tpl",
  ".fm-steps > *",
  ".fm-toc",
  ".fm-figure",
  ".fm-signoff",
  "figure",
  "table",
  "tr",
  "ul",
  "ol",
  "li",
  "pre",
  "img",
];

export type FastrPagedFooter = {
  // The report label; goes bottom-left on every page but a cover's.
  title: string;
  // "Page" and "of", localised: `Page 3 of 12`.
  pageWord: string;
  ofWord: string;
};

export type FastrPagedPage = {
  // 1-based, as printed.
  number: number;
  // 0-based source line of the first anchored block on the page (inside a
  // block continued from the previous page, its first new child), or
  // undefined for a page with no anchored content (should not happen; kept
  // honest).
  firstLine: number | undefined;
  // The wrapped row of firstLine the page opens on, when it opens INSIDE a
  // source line (the editor's layout of a paragraph that runs on from the
  // page before); absent or 0 when it opens at the line's start.
  firstRow?: number;
  // Set when the page opens inside a paragraph: the paragraph's first source
  // line and the wrapped row, counted from its first, the page opens on.
  para?: { line: number; row: number };
  // Every anchored source line on the page, ascending. The editor uses
  // firstLine for the gutter and this list to place breaks inside a rendered
  // block.
  lines: number[];
  // True when the page is a cover's (zero margins, no footer).
  cover: boolean;
  // True when a natural cover opens the page, flush to the top of the sheet
  // through the top margin; the page keeps its bottom margin and footer.
  flushTop: boolean;
  // A page template's areas that hold more than they show, px over each
  // (fastrTemplateOverflow). Absent or empty when none is.
  overfull?: FastrTemplateOverfull[];
  // How far down the page its template's content reaches, as a share of the
  // template (fastrTemplateFill). Absent on a page with no template.
  templateFill?: number;
  // How much of the page the content fills, in the frame's CSS px (top of the
  // flow to the bottom of its lowest block). The editor seeds a page box's
  // filler from it before the box has ever been rendered, so the page reads
  // at its printed height from the first scroll rather than growing as it
  // is measured.
  contentHeight: number;
  // The height, px, of what opens the page of a paragraph that runs on from
  // the page before (the editor's split, cut by the runner: its tail is a
  // paragraph with no source line of its own). Absent when the page opens
  // on a block of its own.
  carried?: number;
};

export type FastrPagedSplit = {
  // 0-based source line of an ATOMIC block that had to be split because it
  // was taller than a page, and the page it starts on.
  line: number;
  page: number;
};

export type FastrPagedBlock = {
  // 0-based source line of a top-level block, and its height at the print
  // column's width, px. The editor takes these as the heights of blocks it
  // has not rendered yet (fastr_markdown_pages.ts lays pages out from them).
  line: number;
  height: number;
  // For a block taller than half a page: where it may continue on the next
  // page, each anchored descendant's 0-based source line and its top as an
  // offset from the block's top, px, ascending. The editor's layout of a
  // block it has not rendered continues it where print would.
  inner?: { line: number; top: number }[];
  // With the runner's `layout` option only: what the editor's page rules
  // take beyond a height (fastr_print_layout.ts lays the pages out from
  // them as the editor would, for a document no editor holds).
  layout?: FastrPagedBlockLayout;
};

export type FastrPagedBlockLayout = {
  // The element: its tag, lower case, and its class attribute.
  tag: string;
  cls: string;
  // The space between the block before it and this one in the flow, px
  // (their margins, collapsed), and this block's own top margin, px, which
  // print keeps whole when the block opens a page.
  gap: number;
  marginTop: number;
  // A paragraph of even rows: how many it wraps to, and a row's height, px.
  rows?: number;
  rowHeight?: number;
  // A table's header rows, px: repeated on every page it continues on to.
  repeat?: number;
  // A list's anchored descendants that follow a sibling element: each one's
  // 0-based source line, its top from the list's top and the space between
  // it and that sibling, px. The editor starts a block at each one a blank
  // source line stands over (fastr_print_layout.ts splits the list there).
  parts?: { line: number; top: number; above: number }[];
  // A contents block's measure (fastrTocPageCuts): its entries' heights, its
  // box's padding and borders, its title's room and its columns, px.
  toc?: { items: number[]; chrome: number; title: number; cols: number };
};

// A measure-only run (fastrPagedRunnerJs) carries blocks alone: total 0, an
// empty sheet, no pages, no splits.
export type FastrPagedResult = {
  total: number;
  // The page box in CSS px, as laid out (sheet size at 96dpi).
  sheet: { width: number; height: number };
  pages: FastrPagedPage[];
  splits: FastrPagedSplit[];
  blocks?: FastrPagedBlock[];
  // Blocks the editor's layout shrank to the room left on their page
  // (fastr_markdown_pages.ts, FastrLayoutBlock.flex): px taken off each.
  fits?: FastrPagedFit[];
  // Set when pagination could not run; pages is then empty.
  error?: string;
};

export type FastrPagedFit = { line: number; shrink: number };

function cssString(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

// The frame and the footer's rule (FastrPageFurniture), drawn on Paged.js's
// own page boxes, never in the content area, so no block moves. The page box
// is positioned (Paged.js's own sheet), so the frame insets from the sheet's
// edge; a filling cover's page keeps it and loses the rule with the footer.
function pageFurnitureCss(
  furniture: FastrPageSetup["furniture"],
  m: number,
): string {
  if (furniture === undefined) return "";
  const out: string[] = [];
  if (furniture.frame !== undefined) {
    const g = fastrFrameGeometry(furniture.frame.style, m);
    const pseudo = ["::before", "::after"];
    g.lines.forEach((line, i) => {
      const at = g.inset + line.at;
      out.push(`.pagedjs_pagebox${pseudo[i]} {
  content: "";
  position: absolute;
  inset: ${at}px;
  border: ${line.width}px solid ${
        i > 0 && furniture.frame!.innerColor !== undefined
          ? furniture.frame!.innerColor
          : furniture.frame!.color
      };
  pointer-events: none;
  z-index: 4;
}`);
    });
  }
  if (furniture.footerRule.length > 0) {
    const r = fastrFooterRuleGeometry(m, furniture.frame?.style);
    out.push(`.pagedjs_margin-bottom { position: relative; }
.pagedjs_margin-bottom::after {
  content: "";
  position: absolute;
  left: ${m}px;
  right: ${m}px;
  bottom: ${r.bottom}px;
  height: ${r.height}px;
  background: ${fastrFooterRuleCss(furniture.footerRule)};
  pointer-events: none;
}
.pagedjs_${COVER_PAGE_NAME}_page .pagedjs_margin-bottom::after { content: none; }`);
  }
  return out.length === 0
    ? ""
    : `/* ── Page furniture (FastrPageFurniture) ──────────────────────────────── */
${out.join("\n")}
`;
}

// The paged stylesheet. Appended AFTER the theme sheet (so it wins on order at
// equal specificity) and only in a paged render — the .html export keeps the
// browser's own print rules.
export function buildFastrPagedCss(
  page: FastrPageSetup,
  footer: FastrPagedFooter,
): string {
  // Whole CSS pixels, the editor's own page box (fastrSheetPx): a page in
  // millimetres stood a fraction of a pixel off the editor's grid.
  const [w, h] = fastrSheetPx(page);
  const m = fastrPageMarginPx(page.margin);
  const furniture = page.furniture;
  const footerType = `font-family: var(--fm-font-body);
    font-size: 8.5pt;
    color: var(--fm-ink-muted);
    vertical-align: middle;`;
  return `/* ── Paged layout (Paged.js) ─────────────────────────────────────────── */
/* The side margins are ZERO on the page and live on the content wrapper
   instead: a band that bleeds side to side then stays inside Paged.js's page
   box (its overflow test compares content width to the box), while the text
   column is inset by the same distance. Top and bottom margins stay on the
   page, where the running footer lives. */
@page {
  size: ${w}px ${h}px;
  margin: ${m}px 0;${
    furniture?.header === undefined ? "" : `
  @top-center {
    content: ${cssString(furniture.header)};
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    padding: 0 ${m}px;
    ${footerType}
  }`
  }
  @bottom-left {
    content: ${
    furniture?.footer === null
      ? "none"
      : furniture?.footer !== undefined
      ? cssString(furniture.footer)
      : "string(fm-title)"
  };
    text-align: left;
    padding-left: ${m}px;
    ${footerType}
  }
  @bottom-right {
    content: ${
    furniture?.pageNumbers === false
      ? "none"
      : `${cssString(footer.pageWord + " ")} counter(page) ${
        cssString(" " + footer.ofWord + " ")
      } counter(pages)`
  };
    text-align: right;
    padding-right: ${m}px;
    font-variant-numeric: tabular-nums;
    ${footerType}
  }
}
/* A cover's page: no margins, no footer, so its ground reaches the paper edge. */
@page ${COVER_PAGE_NAME} {
  margin: 0;${
    furniture?.header === undefined ? "" : `
  @top-center { content: none; }`
  }
  @bottom-left { content: none; }
  @bottom-right { content: none; }
}
${pageFurnitureCss(furniture, m)}
/* The page is Paged.js's box now, not the viewport: no column cap, no page
   padding, and the bleed geometry is exactly the side inset. The runner reads
   the two --fm-print-* lengths to lay the source out at the column width
   before pagination (to find blocks taller than a page). */
html { overflow: visible; --fm-page-area: ${h - 2 * m}px; }
body { max-width: none; margin: 0; padding: 0; }
.pagedjs_page_content > div { padding: 0 ${m}px; box-sizing: border-box; }
/* body too: the theme's html, body rule re-sets the bleed pair on <body>,
   which would otherwise win over the inherited root value. */
:root, body, .fm-doc--wide, .fm-doc--full {
  --fm-measure: 100%;
  --fm-bleed-margin: -${m}px;
  --fm-bleed-pad: ${m}px;
  --fm-print-column: ${w - 2 * m}px;
  --fm-print-area: ${h - 2 * m}px;
}
/* Each sheet paints the document ground; the runner copies a toned or
   image ground from <html> onto the boxes since a page is not the root. */
.pagedjs_pagebox { background: var(--fm-page); }
.${FASTR_PRINT_TITLE_CLASS} {
  display: block;
  height: 0;
  margin: 0;
  padding: 0;
  overflow: hidden;
  font-size: 1px;
  line-height: 0;
  string-set: fm-title content(text);
}
.${FASTR_PRINT_TITLE_CLASS} + * { margin-top: 0; }
/* The title span sits first in the flow; when a filling cover follows it,
   it must share the cover's named page, or Paged.js opens a blank default
   page for it and the cover lands on page 2. */
.${FASTR_PRINT_TITLE_CLASS}:has(+ .fm-cover--fill) { page: ${COVER_PAGE_NAME}; }

/* ── Cover ─────────────────────────────────────────────────────────────────── */
/* A band at the head of page 1: print's height (the screen sheet's 72vh cap
   would make it depend on the frame), the report continuing below it. */
.fm-band.fm-cover {
  min-height: 544px;
  break-inside: avoid;
}
/* Flush to the top of the sheet: pulled up through the page's top margin
   (the page keeps its margins and footer; a named page with no top margin
   would do it too, but Paged.js breaks the page wherever the flow leaves a
   named page, and the report must continue below the cover). Also outranks
   the screen sheet's own negative margin, which pulls the band into the
   document's padding. */
.fm-band.fm-cover:not(.fm-cover--fill) {
  margin-top: calc(-1 * var(--pagedjs-margin-top));
}
/* fill=page: its own page, edge to edge. */
.fm-band.fm-cover--fill {
  page: ${COVER_PAGE_NAME};
  break-after: page;
  /* Side bleed through the wrapper's inset, no block margins: the named
     page's margins are 0, so the box below is the whole sheet. */
  margin: 0 var(--fm-bleed-margin);
  min-height: calc(var(--pagedjs-pagebox-height) - var(--pagedjs-margin-top) - var(--pagedjs-margin-bottom));
  box-sizing: border-box;
}

/* ── Page templates ────────────────────────────────────────────────────────── */
/* A page of its own, its content area tall (the structure sheet's height).
   Its ground is the whole sheet's (the runner paints the page box with it),
   so it needs no room inside it. A template the document opens with shares
   page 1 with the title span: a break there would leave page 1 empty. */
.fm-tpl {
  break-before: page;
  break-after: page;
}
.fm-tpl.fm-tpl { --fm-tpl-pad: 0; }
.${FASTR_PRINT_TITLE_CLASS} + .fm-tpl { break-before: auto; }

/* ── Contents ──────────────────────────────────────────────────────────────── */
/* The contents is a page of its own (the editor's layout ends and starts
   one around it too). Where it already opens a page (the document's first
   block, or straight after a page-filling cover) it breaks only after. */
.fm-toc { break-before: page; break-after: page; }
.fm-toc__part + .fm-toc__part { break-before: page; }
.${FASTR_PRINT_TITLE_CLASS} + .fm-toc, .fm-cover--fill + .fm-toc { break-before: auto; }

/* ── Keep-together, keep-with-next, orphans ────────────────────────────────── */
${FASTR_PAGED_ATOMIC_SELECTORS.join(",\n")} { break-inside: avoid; }
h1, h2, h3, h4, h5, h6 { break-after: avoid; break-inside: avoid; }
li, blockquote, .fm-toc__item { orphans: 3; widows: 3; }
/* A block that continues across pages never leaves its title or kicker
   alone at the foot of one, nor its standfirst alone at the head of the
   next. */
.fm-callout__title, .fm-card__title, .fm-kicker { break-after: avoid; break-inside: avoid; }
.fm-dek { break-before: avoid; break-inside: avoid; }
/* Repeated header rows (cloned by the runner) never split from their table. */
thead { display: table-header-group; break-inside: avoid; }

/* ── Explicit breaks ───────────────────────────────────────────────────────── */
/* The marker takes no room and never overflows: out of the flow, pinned to
   the page's top corner, so it stays on the page it follows however full
   that page is. Pushed to the next page by a margin, it would sit there
   alone and force a break after itself: a blank page. */
.fm-pagebreak {
  break-after: page;
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  margin: 0;
  padding: 0;
}
[data-break="before"] { break-before: page; }
[data-break="after"] { break-after: page; }
/* The tail of a paragraph the editor ran on to the next page (the runner
   cuts it off its head): it opens the page, with no margin of its own. */
p[data-fm-cont] { break-before: page; margin-top: 0 !important; }
/* Paged.js rewrites an of-type selector as an attribute it stamps on the
   element, at an attribute's specificity, so the theme sheet's
   .fm-quote > p:last-of-type { margin-bottom: 0 } lost to .fm-quote > p
   under pagination: a quote with a cite printed a paragraph's margin
   (about 10px) taller than the editor draws it and than every layout that
   decides the pages counts it. Important, the stamped rule wins. */
.fm-quote > p:last-of-type { margin-bottom: 0 !important; }

/* ── Numbered sections under pagination ───────────────────────────────────── */
/* The theme sheet numbers body > .fm-numbered--sec. Paged.js applies counter declarations
   by matching each rule's selector against the SOURCE fragment at parse time
   (neither body nor the page boxes exist there), so the renderer stamps
   fm-numbered on the top-level headings of a numbered document and the
   counters ride on that class alone. Every counter is reset once on
   .pagedjs_pages by Paged.js itself. */
.fm-numbered--sec {
  counter-increment: fm-sec;
  counter-reset: fm-sub 0;
}
.fm-numbered--sec::before {
  content: counter(fm-sec) ". ";
  color: var(--fm-accent-text);
}
.fm-numbered--sub { counter-increment: fm-sub; }
.fm-numbered--sub::before {
  content: counter(fm-sec) "." counter(fm-sub) " ";
  color: var(--fm-accent-text);
}

/* ── Contents: page numbers ────────────────────────────────────────────────── */
.fm-toc__item a {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1em;
}
.fm-toc__item a::after {
  content: target-counter(attr(href url), page);
  color: var(--fm-ink-muted);
  font-variant-numeric: tabular-nums;
}
`;
}

// The page starts the editor decided (fastr_markdown_pages.ts), forced on
// Paged.js: the block anchored to each line opens a page, and no other
// break does. The editor already ended a page at every marker and break
// attribute (and carried a heading onto the page a break=before block
// starts), so those rules yield here, or print would break twice. A forced
// start inside a block (one the editor continued across pages) marks its
// anchor for the runner, which releases the block from keeping whole.
// Paged.js still pushes a block that overflows print's page (the editor
// keeps a safety margin so that it should not).
export function fastrForcedBreaksCss(lines: readonly number[]): string {
  const rules = lines.map((l) =>
    `[data-line="${l}"] { break-before: page !important; }\n[data-line="${l}"]:not([data-line="${l}"] *) { --fm-forced: 1; }`
  );
  return `/* ── Page starts, as the editor laid them out ─────────────────────────── */
.fm-pagebreak, [data-break="after"], .fm-tpl, .fm-toc { break-after: auto; }
[data-break="before"], .fm-tpl, .fm-toc { break-before: auto; }
.fm-toc__part + .fm-toc__part { break-before: page !important; }
${rules.join("\n")}
`;
}

// The figures the editor shrank to fill their pages, as print must draw
// them: each figure's image at the height the editor gave it (the paged
// sheet's cap is the ceiling; a fit is always under it). The editor and
// the PDF share one 96dpi px, so the number carries over as it is.
export function fastrFigureFitCss(
  fits: readonly { line: number; height: number }[],
): string {
  if (fits.length === 0) return "";
  const rules = fits.map((f) =>
    `figure[data-line="${f.line}"] img { max-height: ${
      Math.floor(f.height * 64 + 1e-6) / 64
    }px !important; }`
  );
  return `/* ── Figures sized to their pages, as the editor laid them out ─────────── */
${rules.join("\n")}
`;
}

// The paragraphs the editor ran on to a next page (fastrParagraphSplits):
// each one's wrapped rows, counted from its first, that open a page. The
// runner reads them off the paragraph and cuts it there.
export function fastrParagraphSplitsCss(
  splits: readonly { line: number; rows: readonly number[] }[],
): string {
  if (splits.length === 0) return "";
  const rules = splits.map((sp) =>
    `p[data-line="${sp.line}"] { --fm-split-rows: "${sp.rows.join(" ")}"; }`
  );
  return `/* ── Paragraphs that run on to the next page, as the editor laid them out ─ */
${rules.join("\n")}
`;
}

// The gaps the editor stretched to set a page (live_preview_extension's
// stretchField): the block after each gap takes the whole gap as its top
// margin, print's own collapsed margin plus the stretch, so the page reads
// as the editor's.
export function fastrGapStretchCss(
  gaps: readonly { line: number; marginTop: number }[],
): string {
  if (gaps.length === 0) return "";
  // The outermost element of the line only: a blockquote's paragraph shares
  // its line, and would take the margin a second time inside the box.
  const rules = gaps.map((g) =>
    `[data-line="${g.line}"]:not([data-line="${g.line}"] *) { margin-top: ${
      Math.floor(g.marginTop * 64 + 1e-6) / 64
    }px !important; }`
  );
  return `/* ── Gaps stretched to set the page, as the editor laid them out ──────── */
${rules.join("\n")}
`;
}

// The hidden title element the builder puts first in <body>: `string-set`
// reads its text into the running footer.
export function fastrPrintTitleHtml(title: string): string {
  return `<span class="${FASTR_PRINT_TITLE_CLASS}">${
    escapeReportHtml(title)
  }</span>`;
}

// The in-document runner. Assumes the Paged.js polyfill has loaded with
// window.PagedConfig = { auto: false } (so nothing runs before this) and
// publishes a FastrPagedResult on window[FASTR_PAGED_GLOBAL]. Plain ES5-ish
// script text on purpose: it is inlined into a document, not bundled.
// measureOnly: the block heights alone (the editor's layout hints), measured
// before pagination would start; needs no polyfill and never paginates.
// layout: each block's FastrPagedBlockLayout too.
export function fastrPagedRunnerJs(
  opts: { measureOnly?: boolean; layout?: boolean } = {},
): string {
  const atomic = JSON.stringify(FASTR_PAGED_ATOMIC_SELECTORS.join(", "));
  return `(function () {
  var G = ${JSON.stringify(FASTR_PAGED_GLOBAL)};
  var MEASURE_ONLY = ${opts.measureOnly === true};
  var LAYOUT = ${opts.layout === true};
  var ATOMIC = ${atomic};
  // The same blocks, minus the ones the pre-pass released as taller than a page.
  var ATOMIC_WHOLE = ATOMIC.split(", ").map(function (s) { return s + ":not([data-fm-overflow])"; }).join(", ");
  var blockHeights = [];
  function publish(r) { window[G] = r; }
  function fail(e) {
    publish({ total: 0, sheet: { width: 0, height: 0 }, pages: [], splits: [],
      error: String(e && e.message ? e.message : e) });
  }
  if (!MEASURE_ONLY && (!window.Paged || !window.PagedPolyfill)) { fail("Paged.js did not load"); return; }
  var html = document.documentElement;
  var ground = window.getComputedStyle(html);
  // Blocks taller than a page cannot keep together. Paged.js would push such
  // a block whole to the next page (stranding its heading) and split it
  // there; releasing it here lets it start in place and split at the first
  // boundary its children allow (rows, items, paragraphs keep their own
  // rule). Measured with the source laid out at the print column's width,
  // which is the only moment that width is knowable before pagination.
  function releaseOverTall() {
    var px = function (name) { return parseFloat(ground.getPropertyValue(name)) || 0; };
    var column = px("--fm-print-column");
    var area = px("--fm-print-area");
    if (!(column > 0) || !(area > 0)) return;
    var body = document.body;
    var prev = { width: body.style.width, margin: body.style.margin };
    body.style.width = column + "px";
    body.style.margin = "0";
    // The figure reserve (FASTR_FIGURE_PAGE_CEILING's note), first: every
    // figure's height below depends on it.
    var reserveProbe = document.createElement("div");
    reserveProbe.innerHTML = document.querySelector(".fm-figure__source")
      ? ${JSON.stringify(fastrFigureReserveProbeHtml(true))}
      : ${JSON.stringify(FASTR_FIGURE_RESERVE_PROBE_HTML)};
    body.appendChild(reserveProbe);
    var reserve = 0;
    var probes = reserveProbe.querySelectorAll("[data-fm-reserve-probe]");
    for (var pr = 0; pr < probes.length; pr++) {
      var fig = probes[pr].querySelector("figure");
      if (!fig) continue;
      reserve = Math.max(reserve, fig.getBoundingClientRect().bottom - probes[pr].getBoundingClientRect().top);
    }
    body.removeChild(reserveProbe);
    if (reserve > 0) {
      html.style.setProperty(${
    JSON.stringify(FASTR_FIGURE_RESERVE_VAR)
  }, (Math.ceil(reserve) + ${FASTR_FIGURE_RESERVE_SLACK_PX}) + "px");
    }
    // Every top-level block's height at this width, for the editor's own
    // page layout (the blocks it has not rendered take these).
    var prevFlow = null;
    for (var t = 0; t < body.children.length; t++) {
      var tb = body.children[t];
      var tl = parseInt(tb.getAttribute("data-line"), 10);
      if (isNaN(tl)) continue;
      var tbr = tb.getBoundingClientRect();
      var entry = { line: tl, height: Math.round(tbr.height * 100) / 100 };
      if (LAYOUT) {
        var tcs = window.getComputedStyle(tb);
        var lay = {
          tag: tb.tagName.toLowerCase(),
          cls: tb.getAttribute("class") || "",
          gap: 0,
          marginTop: Math.round((parseFloat(tcs.marginTop) || 0) * 100) / 100
        };
        // Out of the flow (the page break's marker): it stands between no
        // two blocks, and the next block's gap is to the block before it.
        if (tcs.position !== "absolute" && tcs.position !== "fixed" && tcs.display !== "none") {
          if (prevFlow) lay.gap = Math.round((tbr.top - prevFlow.getBoundingClientRect().bottom) * 100) / 100;
          prevFlow = tb;
        }
        if (tb.tagName === "P") {
          var rowH = parseFloat(tcs.lineHeight);
          var rowN = rowH > 0 ? Math.round(tbr.height / rowH) : 0;
          if (rowN >= 1 && Math.abs(rowN * rowH - tbr.height) <= 1.5) {
            lay.rows = rowN;
            lay.rowHeight = rowH;
          }
        }
        // A list's anchored descendants that follow a sibling (an item after
        // the first, a second paragraph inside an item): where the editor
        // may start another block, when a blank source line stands over one.
        if (tb.tagName === "UL" || tb.tagName === "OL") {
          var parts = [];
          var ds = tb.querySelectorAll("[data-line]");
          for (var w = 0; w < ds.length; w++) {
            var dl = parseInt(ds[w].getAttribute("data-line"), 10);
            var pv = ds[w].previousElementSibling;
            if (isNaN(dl) || dl <= tl || !pv) continue;
            var dr = ds[w].getBoundingClientRect();
            parts.push({
              line: dl,
              top: Math.round((dr.top - tbr.top) * 100) / 100,
              above: Math.round((dr.top - pv.getBoundingClientRect().bottom) * 100) / 100
            });
          }
          if (parts.length > 0) lay.parts = parts;
        }
        var thead = tb.tagName === "TABLE" ? tb.querySelector(":scope > thead") : tb.querySelector(":scope > table > thead");
        if (thead) lay.repeat = Math.round(thead.getBoundingClientRect().height * 100) / 100;
        // A contents block: its entries, box and title as measured, which
        // the editor's rules cut into pages (fastrTocPageCuts).
        if (tb.classList.contains("fm-toc")) {
          var lis = tb.querySelectorAll(".fm-toc__item");
          if (lis.length > 0) {
            var tbox = tb.querySelector(".fm-toc__part") || tb;
            var bcs = window.getComputedStyle(tbox);
            var nb = function (v) { return parseFloat(v) || 0; };
            var tt = tb.querySelector(".fm-toc__title");
            var th = 0;
            if (tt) {
              var tts = window.getComputedStyle(tt);
              th = tt.getBoundingClientRect().height + nb(tts.marginTop) + nb(tts.marginBottom);
            }
            var hs = [];
            for (var z = 0; z < lis.length; z++) hs.push(Math.round(lis[z].getBoundingClientRect().height * 100) / 100);
            lay.toc = {
              items: hs,
              chrome: Math.round((nb(bcs.paddingTop) + nb(bcs.paddingBottom) + nb(bcs.borderTopWidth) + nb(bcs.borderBottomWidth)) * 100) / 100,
              title: Math.round(th * 100) / 100,
              cols: tb.querySelector(".fm-toc__list--columns") ? 2 : 1
            };
          }
        }
        entry.layout = lay;
      }
      // A block taller than half a page: where it may continue (its
      // anchored descendants' tops, one per position, the outer element
      // first), for the editor's layout of a block it has not rendered.
      if (tbr.height > area * 0.5) {
        var found = [];
        var ans = tb.querySelectorAll("[data-line]");
        for (var u = 0; u < ans.length; u++) {
          var al = parseInt(ans[u].getAttribute("data-line"), 10);
          if (isNaN(al) || al <= tl) continue;
          var atop = ans[u].getBoundingClientRect().top - tbr.top;
          if (atop <= 0.5) continue;
          found.push({ line: al, top: Math.round(atop * 100) / 100 });
        }
        found.sort(function (p, q) { return p.top - q.top; });
        var inner = [];
        for (var d = 0; d < found.length; d++) {
          if (inner.length > 0 && Math.abs(inner[inner.length - 1].top - found[d].top) < 0.5) continue;
          inner.push(found[d]);
        }
        if (inner.length > 0) entry.inner = inner;
      }
      blockHeights.push(entry);
    }
    var blocks = document.querySelectorAll(ATOMIC);
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.classList.contains("fm-cover") || b.classList.contains("fm-tpl")) continue;
      if (b.getBoundingClientRect().height > area * 0.97) {
        b.style.breakInside = "auto";
        b.setAttribute("data-fm-overflow", "");
      }
    }
    // A block the editor continued across pages: the forced page start
    // inside it (fastrForcedBreaksCss marks the anchor) releases it and
    // every block around it, whatever their heights.
    var anchors = document.querySelectorAll("[data-line]");
    for (var q = 0; q < anchors.length; q++) {
      var an = anchors[q];
      if (window.getComputedStyle(an).getPropertyValue("--fm-forced").trim() !== "1") continue;
      // The editor starts a page here: a heading, or a section's lead-in
      // (FASTR_OPENING_KEEP_CSS), directly above must not hold it back
      // (afterParsed drops its keep-with-next).
      var above = an.previousElementSibling;
      if (above && /^(H[1-6]|P|UL|OL)$/.test(above.tagName)) above.setAttribute("data-fm-release-after", "");
      var host = an.parentElement ? an.parentElement.closest(ATOMIC) : null;
      while (host) {
        if (!host.classList.contains("fm-cover") && !host.classList.contains("fm-tpl")) {
          host.style.breakInside = "auto";
          host.setAttribute("data-fm-overflow", "");
        }
        host = host.parentElement ? host.parentElement.closest(ATOMIC) : null;
      }
    }
    // A paragraph the editor ran on to the next page: cut in two at the head
    // of the row that opens the page (its rows here are the editor's: the
    // same column, the same type), the tail a paragraph of its own that
    // starts the page. Read a character at a time: a row begins where a
    // character stands lower than the one before it.
    var paras = document.querySelectorAll("p[data-line]");
    for (var pi = 0; pi < paras.length; pi++) {
      var para = paras[pi];
      var spec = window.getComputedStyle(para).getPropertyValue("--fm-split-rows").replace(/"/g, "").trim();
      if (!spec) continue;
      var wanted = spec.split(/\s+/).map(Number).filter(function (n) { return n > 0; });
      wanted.sort(function (x, y) { return y - x; });
      var heads = [];
      var walker = document.createTreeWalker(para, NodeFilter.SHOW_TEXT);
      var probe = document.createRange();
      var rowIndex = 0;
      var rowTop = null;
      var rowH = 0;
      var tn;
      while ((tn = walker.nextNode())) {
        var len = tn.nodeValue.length;
        for (var ci = 0; ci < len; ci++) {
          probe.setStart(tn, ci);
          probe.setEnd(tn, ci + 1);
          var rects = probe.getClientRects();
          if (rects.length === 0 || (rects[0].width === 0 && rects[0].height === 0)) continue;
          if (rowTop === null) {
            rowTop = rects[0].top;
            rowH = rects[0].height;
          } else if (rects[0].top > rowTop + rowH / 2) {
            rowIndex++;
            rowTop = rects[0].top;
            rowH = rects[0].height;
            heads[rowIndex] = { node: tn, offset: ci };
          }
        }
      }
      var justified = window.getComputedStyle(para).textAlign === "justify";
      // From the last row wanted to the first: a cut leaves what stands
      // before it untouched.
      for (var wi = 0; wi < wanted.length; wi++) {
        var head = heads[wanted[wi]];
        if (!head) continue;
        var cut = document.createRange();
        cut.setStart(head.node, head.offset);
        cut.setEnd(para, para.childNodes.length);
        var tail = para.cloneNode(false);
        tail.removeAttribute("data-line");
        tail.removeAttribute("id");
        tail.setAttribute("data-fm-cont", "");
        tail.appendChild(cut.extractContents());
        para.parentNode.insertBefore(tail, para.nextSibling);
        if (justified) para.style.textAlignLast = "justify";
        // The part above a cut ends its page there: it keeps with nothing
        // after it. A section's lead-in (kept with the figure it introduces,
        // afterParsed) that the editor ran on to the next page otherwise
        // held its own tail back, the break climbed to the heading above,
        // and Paged.js printed the heading alone and dropped the rest of
        // the document.
        para.setAttribute("data-fm-release-after", "");
      }
    }
    body.style.width = prev.width;
    body.style.margin = prev.margin;
  }
  var groundStyle = {
    backgroundColor: ground.backgroundColor,
    backgroundImage: ground.backgroundImage,
    backgroundSize: ground.backgroundSize,
    backgroundPosition: ground.backgroundPosition,
    backgroundRepeat: ground.backgroundRepeat
  };
  // Paged.Handler is an ES class: it must be extended with class syntax.
  if (!MEASURE_ONLY) {
  class FmHandler extends window.Paged.Handler {
    constructor(chunker, polisher, caller) { super(chunker, polisher, caller); }
    // A table continued on a new page gets its header row back. Paged.js
    // builds the continuation's table/tbody/tr chain itself (rebuildAncestors)
    // and then appends the first cell through this hook, so the header is
    // inserted the moment the first node lands inside a split table: before
    // the remaining rows are measured, so its height counts against the page.
    renderNode(clone, source) {
      var el = clone && clone.nodeType === 1 ? clone : clone && clone.parentElement;
      if (!el || !el.closest) return;
      var table = el.closest("table[data-split-from]");
      if (!table || table.querySelector(":scope > thead")) return;
      var src = source && source.nodeType === 1 ? source : source && source.parentElement;
      var srcTable = src && src.closest ? src.closest("table") : null;
      var thead = srcTable && srcTable.querySelector(":scope > thead");
      if (thead) table.insertBefore(thead.cloneNode(true), table.firstChild);
    }
    // Paged.js copies the stylesheet's break-inside: avoid onto the source as
    // a data attribute at parse time, and its text walker trusts that
    // attribute. A block the pre-pass released (taller than a page) must lose
    // it too, or the walker refuses every break inside it and the layout
    // loops back to re-render the block whole.
    afterParsed(parsed) {
      var released = parsed.querySelectorAll("[data-fm-overflow]");
      for (var i = 0; i < released.length; i++) {
        released[i].removeAttribute("data-break-inside");
      }
      // Keep-with-next must end somewhere. A run of headings each kept with
      // the next is a chain Paged.js can never break: a run taller than a
      // page printed its first page twice and lost the rest. Only the last
      // two headings of a run keep with what follows, and none where the
      // editor forced a page start under it.
      var heads = parsed.querySelectorAll("h1, h2, h3, h4, h5, h6");
      for (var h = 0; h < heads.length; h++) {
        var n1 = heads[h].nextElementSibling;
        var n2 = n1 ? n1.nextElementSibling : null;
        var longRun = n1 && n2 && /^H[1-6]$/.test(n1.tagName) && /^H[1-6]$/.test(n2.tagName);
        if (longRun || heads[h].hasAttribute("data-fm-release-after")) {
          heads[h].removeAttribute("data-break-after");
        }
      }
      // A section's lead-in keeps with the figure or table it introduces,
      // as the editor's layout moves them together (fastrOpeningStart): the
      // paragraphs or lists (FASTR_OPENING_LEAD_BLOCKS at most) between a
      // heading and that block keep with what follows, as the heading does. Set here, not in
      // the sheet: Paged.js splits a rule's selector list at every comma,
      // so the selectors this takes cannot be written there. Never where
      // the editor starts a page on the block (data-fm-release-after).
      var introduced = parsed.querySelectorAll("figure.fm-figure, table");
      for (var it = 0; it < introduced.length; it++) {
        var run = [];
        var up = introduced[it].previousElementSibling;
        while (up && /^(P|UL|OL)$/.test(up.tagName) && run.length <= ${FASTR_OPENING_LEAD_BLOCKS}) {
          run.push(up);
          up = up.previousElementSibling;
        }
        if (run.length === 0 || run.length > ${FASTR_OPENING_LEAD_BLOCKS} || !up || !/^H[1-6]$/.test(up.tagName)) continue;
        for (var ri = 0; ri < run.length; ri++) {
          if (!run[ri].hasAttribute("data-fm-release-after")) run[ri].setAttribute("data-break-after", "avoid");
        }
      }
      // Paged.js marks "the displayed element after" a break-after: avoid
      // heading so its walker keeps the two together; in the detached source
      // it skips the heading's real neighbour and marks a later block, which
      // then drags an unrelated block back as the break point. Re-derive the
      // flag from plain sibling order: only the next element sibling of a
      // flagged element carries it.
      var flagged = parsed.querySelectorAll("[data-previous-break-after]");
      for (var f = 0; f < flagged.length; f++) {
        var el = flagged[f];
        var before = el.previousElementSibling;
        while (before && before.classList.contains(${
    JSON.stringify(FASTR_PRINT_TITLE_CLASS)
  })) {
          before = before.previousElementSibling;
        }
        if (!before || before.getAttribute("data-break-after") !== el.getAttribute("data-previous-break-after")) {
          el.removeAttribute("data-previous-break-after");
        }
      }
      var avoiders = parsed.querySelectorAll("[data-break-after]");
      for (var a = 0; a < avoiders.length; a++) {
        var next = avoiders[a].nextElementSibling;
        if (next && !next.hasAttribute("data-previous-break-after")) {
          next.setAttribute("data-previous-break-after", avoiders[a].getAttribute("data-break-after"));
        }
      }
    }
    // Keep-together and keep-with-next, made robust. Paged.js finds where the
    // overflow starts; when that is INSIDE a block that must stay whole (and
    // fits on a page), the break moves to the block itself, so the whole
    // block moves to the next page instead of leaving an empty shell behind.
    // Then, if a heading sits directly before that block, the break moves to
    // the heading, which keeps it with what follows. The overflow range is
    // widened to match, or the moved content would print twice. A block that
    // is already the first thing on the page is left to split (it cannot
    // move any further up).
    onBreakToken(breakToken, overflow, rendered) {
      if (!breakToken || !breakToken.node || !rendered) return;
      var node = breakToken.node;
      var el = node.nodeType === 1 ? node : node.parentElement;
      if (!el || !el.closest) return;
      var parent = rendered.parentElement;
      var box = parent ? parent.getBoundingClientRect() : null;
      var top = rendered.getBoundingClientRect().top;
      var renderedOf = function (source) {
        var ref = source.getAttribute && source.getAttribute("data-ref");
        return ref ? rendered.querySelector('[data-ref="' + ref + '"]') : null;
      };
      // Whether nothing of the page is rendered above the source's fragment.
      // A block that overflowed is fragmented across Paged.js's overflow
      // column to the right, whose top is the page's top, so its bounding
      // box misleads: measure its FIRST fragment, and inside the page box.
      var firstOnPage = function (source) {
        var r = renderedOf(source);
        if (r === null) return false;
        var rects = r.getClientRects();
        var rect = rects.length > 0 ? rects[0] : r.getBoundingClientRect();
        return rect.top - top < 4 && (!box || rect.left < box.right);
      };
      // A break at the page's FIRST block while that block fits would leave
      // the page empty and start the block over on the next one (the loop a
      // stray keep-with-next flag produced). Break at the first thing that
      // actually overflows instead: the first wrapper child beyond the page's
      // bottom or in Paged.js's overflow column to the right.
      var kids = rendered.children;
      var firstContent = kids[0];
      while (firstContent && firstContent.classList.contains(${
    JSON.stringify(FASTR_PRINT_TITLE_CLASS)
  })) {
        firstContent = firstContent.nextElementSibling;
      }
      if (box && el.nodeType === 1 && firstContent && renderedOf(el) === firstContent && breakToken.offset === 0) {
        var fr = firstContent.getBoundingClientRect();
        if (fr.bottom <= box.bottom + 1 && fr.left < box.right) {
          for (var k = 0; k < kids.length; k++) {
            var kr = kids[k].getBoundingClientRect();
            if (kr.top >= box.bottom || kr.left >= box.right) {
              var ref = kids[k].getAttribute("data-ref");
              var src = ref ? node.ownerDocument.querySelector('[data-ref="' + ref + '"]') : null;
              if (!src) src = breakToken.node.parentNode ? breakToken.node.parentNode.querySelector('[data-ref="' + ref + '"]') : null;
              if (src) {
                breakToken.node = src;
                breakToken.offset = 0;
                overflow.setStartBefore(kids[k]);
              }
              return;
            }
          }
          return;
        }
      }
      var block = el.closest(ATOMIC_WHOLE);
      if (!block) {
        // A break at the very first thing inside a block that may split (a
        // callout's title, a band's kicker, the first step) is a break
        // BEFORE that block: nothing of it stays on this page. Climb while
        // the node opens its parent, so the heading above the block travels
        // with it, exactly as it would with an atomic block.
        var atStart = el.nodeType === 1 && breakToken.offset === 0 ||
          node.nodeType === 3 && breakToken.offset === 0 && !node.previousSibling;
        if (!atStart) return;
        var cur = el;
        var opens = function (x) {
          var parent = x.parentElement;
          if (!parent) return false;
          var first = parent.firstElementChild;
          while (first && first.classList.contains(${
    JSON.stringify(FASTR_PRINT_TITLE_CLASS)
  })) {
            first = first.nextElementSibling;
          }
          return first === x;
        };
        while (opens(cur)) cur = cur.parentElement;
        if (cur === el && el.parentElement) return;
        block = cur;
      }
      if (firstOnPage(block)) return;
      var target = block;
      for (;;) {
        var prev = target.previousElementSibling;
        while (prev && prev.classList && prev.classList.contains(${
    JSON.stringify(FASTR_PRINT_TITLE_CLASS)
  })) {
          prev = prev.previousElementSibling;
        }
        if (!prev || !/^(H[1-6]|P|UL|OL)$/.test(prev.tagName) || firstOnPage(prev)) break;
        // Only a heading, or a section's lead-in (FASTR_OPENING_KEEP_CSS),
        // that still keeps with what follows (afterParsed).
        if (!prev.hasAttribute("data-break-after")) break;
        target = prev;
      }
      breakToken.node = target;
      breakToken.offset = 0;
      var rt = renderedOf(target);
      if (rt && overflow) overflow.setStartBefore(rt);
    }
    // The document ground (a tone, a literal colour, an image) belongs to
    // every sheet; the page box is what the PDF prints.
    afterPageLayout(pageElement) {
      var box = pageElement.querySelector(".pagedjs_pagebox");
      if (!box) return;
      paintGround(box, groundStyle);
    }
  }
  window.Paged.registerHandlers(FmHandler);
  }
  function paintGround(box, ground) {
    if (ground.backgroundColor && ground.backgroundColor !== "rgba(0, 0, 0, 0)") {
      box.style.backgroundColor = ground.backgroundColor;
    }
    if (ground.backgroundImage && ground.backgroundImage !== "none") {
      box.style.backgroundImage = ground.backgroundImage;
      box.style.backgroundSize = ground.backgroundSize;
      box.style.backgroundPosition = ground.backgroundPosition;
      box.style.backgroundRepeat = ground.backgroundRepeat;
    }
  }
  function collect() {
    var pages = [];
    var splits = [];
    var boxes = document.querySelectorAll(".pagedjs_page");
    var sheet = { width: 0, height: 0 };
    for (var i = 0; i < boxes.length; i++) {
      var el = boxes[i];
      if (i === 0) {
        var r = el.getBoundingClientRect();
        sheet = { width: Math.round(r.width), height: Math.round(r.height) };
      }
      var anchored = el.querySelectorAll("[data-line]");
      var lines = [];
      var firstLine = undefined;
      for (var j = 0; j < anchored.length; j++) {
        var a = anchored[j];
        var n = parseInt(a.getAttribute("data-line"), 10);
        if (isNaN(n)) continue;
        // A table continued from the previous page repeats its header rows
        // (below): their lines are the table's, not this page's.
        var head = a.closest ? a.closest("thead") : null;
        if (head && head.parentElement && head.parentElement.hasAttribute("data-split-from")) continue;
        if (lines.indexOf(n) === -1) lines.push(n);
        // A block continued from the previous page (a callout, band or
        // steps block that split) opens the page with its cloned box, whose
        // line is the block's own; the page starts at the first thing INSIDE
        // it that is new here, not at the block.
        var continued = a.hasAttribute("data-split-from") && a.querySelector("[data-line]") !== null;
        if (firstLine === undefined && !continued) firstLine = n;
      }
      lines.sort(function (a, b) { return a - b; });
      var splitHeads = el.querySelectorAll("[data-split-to]");
      for (var k = 0; k < splitHeads.length; k++) {
        var s = splitHeads[k];
        if (!s.matches(ATOMIC)) continue;
        // Only the OUTERMOST split block is reported: a split band's inner
        // paragraph is the same event, not a second one.
        var outer = s.parentElement && s.parentElement.closest("[data-split-to]");
        if (outer && outer.matches(ATOMIC)) continue;
        var ln = parseInt(s.getAttribute("data-line"), 10);
        if (!isNaN(ln)) splits.push({ line: ln, page: i + 1 });
      }
      var flow = el.querySelector(".pagedjs_page_content > div");
      var contentHeight = 0;
      var flushTop = false;
      var carried = 0;
      if (flow) {
        var flowTop = flow.getBoundingClientRect().top;
        var top = flowTop;
        var bottom = flowTop;
        var wholeBottom = flowTop;
        for (var c = 0; c < flow.children.length; c++) {
          var child = flow.children[c];
          var cr = child.getBoundingClientRect();
          // A natural cover rises into the top margin: the content starts
          // there, not at the flow's top.
          if (cr.top < top && cr.height > 0) top = cr.top;
          if (cr.bottom > bottom) bottom = cr.bottom;
          // A block that continues on the next page (a paragraph split at
          // its lines, an over-tall block) is not part of this page's
          // content as the editor draws it: the editor keeps a block whole
          // and puts it on the page it starts on, the next one. The height
          // stops at the last whole block, so the editor's own measure of
          // the same lines compares with it.
          if (!child.hasAttribute("data-split-to") && cr.bottom > wholeBottom) wholeBottom = cr.bottom;
        }
        contentHeight = Math.round((wholeBottom > top ? wholeBottom : bottom) - top);
        var firstBlock = flow.firstElementChild;
        while (firstBlock && firstBlock.classList.contains(${
    JSON.stringify(FASTR_PRINT_TITLE_CLASS)
  })) {
          firstBlock = firstBlock.nextElementSibling;
        }
        flushTop = !!firstBlock && firstBlock.classList.contains("fm-cover") &&
          !firstBlock.classList.contains("fm-cover--fill");
        // The tail of a paragraph the editor ran on from the page before.
        while (firstBlock && firstBlock.matches("p[data-fm-cont]")) {
          carried += firstBlock.getBoundingClientRect().height;
          firstBlock = firstBlock.nextElementSibling;
        }
      }
      // A page template on a ground of its own: that ground is the sheet's,
      // and the footer takes the ground's muted ink. Here, once the page
      // holds its content (afterPageLayout runs before it does).
      var tplGround = el.querySelector(".pagedjs_page_content .fm-tpl");
      var tplBox = el.querySelector(".pagedjs_pagebox");
      if (tplGround && tplBox && /\\bfm-(tone|has-bg|has-bgimage)\\b/.test(tplGround.className)) {
        var tplStyle = window.getComputedStyle(tplGround);
        paintGround(tplBox, tplStyle);
        var muted = tplStyle.getPropertyValue("--fm-ink-muted");
        if (muted) el.style.setProperty("--fm-ink-muted", muted);
      }
      // A page template's areas that hold more than they can show.
      var overfull = [];
      var templateFill = undefined;
      var tpls = el.querySelectorAll(".fm-tpl");
      for (var tq = 0; tq < tpls.length; tq++) {
        var tplFill = ${FASTR_TEMPLATE_FILL_JS}(tpls[tq]);
        templateFill = templateFill === undefined ? tplFill : Math.min(templateFill, tplFill);
        var tplLine = parseInt(tpls[tq].getAttribute("data-line"), 10);
        var tplOver = ${FASTR_TEMPLATE_OVERFLOW_JS}(tpls[tq]);
        for (var to = 0; to < tplOver.length; to++) {
          overfull.push({ line: isNaN(tplLine) ? -1 : tplLine, area: tplOver[to].area, px: tplOver[to].px });
        }
      }
      pages.push({
        number: i + 1,
        firstLine: firstLine,
        lines: lines,
        overfull: overfull,
        templateFill: templateFill,
        cover: el.classList.contains("pagedjs_" + ${
    JSON.stringify(COVER_PAGE_NAME)
  } + "_page"),
        flushTop: flushTop,
        contentHeight: contentHeight,
        carried: carried > 0 ? Math.round(carried * 100) / 100 : undefined
      });
    }
    publish({ total: boxes.length, sheet: sheet, pages: pages, splits: splits, blocks: blockHeights });
  }
  // Everything the layout depends on, before Paged.js measures a line: the
  // stylesheets (a theme's @import of its fonts arrives after the script
  // runs; fonts.ready alone resolves before those faces are even known),
  // then a layout so the text asks for its faces, then the faces and the
  // images. Otherwise a run measures fallback fonts and the pages differ
  // from the editor's, and from the next run's.
  function ready() {
    var loaded = document.readyState === "complete"
      ? Promise.resolve()
      : new Promise(function (res) { window.addEventListener("load", function () { res(); }, { once: true }); });
    return loaded.then(function () {
      void document.body.offsetHeight;
      var imgs = Array.prototype.slice.call(document.images);
      var decodes = imgs.map(function (img) {
        return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
      });
      var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      return Promise.all(decodes.concat([fonts]));
    });
  }
  if (MEASURE_ONLY) {
    ready().then(function () {
      releaseOverTall();
      publish({ total: 0, sheet: { width: 0, height: 0 }, pages: [], splits: [], blocks: blockHeights });
    }).catch(fail);
    return;
  }
  ready().then(function () {
    releaseOverTall();
    return window.PagedPolyfill.preview();
  }).then(function () {
    // A macrotask so target-counters and string-sets have been written. A
    // timer rather than an animation frame: a hidden layout frame (the
    // editor's) is not guaranteed frames, and neither is a headless run.
    return new Promise(function (res) { setTimeout(res, 0); });
  }).then(collect).catch(fail);
})();`;
}
