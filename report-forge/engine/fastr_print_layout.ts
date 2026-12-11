// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// =============================================================================
// The editor's page layout of a document no editor holds.
//
// The editor decides the pages of the document it shows (layoutFastrPages on
// its own measures) and print follows those breaks. A document that is not in
// an editor (a draft an assistant is about to propose) has no such decision,
// and left to Paged.js alone it breaks by print's own rules, which differ
// from the editor's where it matters to a page check: print keeps a paragraph
// whole where the editor runs it on to the next page, and print fills a page
// to the pixel where the editor keeps a few px free at its foot. A page check
// laid out that way reports pages the author will never see.
//
// This lays such a document out by the EDITOR's rules instead: the same pure
// layout, on blocks built from print's measure of the document at the print
// column (the runner's `layout` detail, report_fastr_paged.ts), put together
// the way the editor puts its own blocks together (flowBlocksOf in
// ui/editor/live_preview_extension.tsx, which this mirrors and must follow).
// The result's page starts and paragraph splits are then forced on Paged.js,
// as an export forces the editor's (ui/paginator.ts, rules: "editor").
// =============================================================================

import { fastrLiveRegions } from "./fastr_live_regions.ts";
import {
  FASTR_TEMPLATE_SLACK_PX,
  fastrBlockFillsPage,
  fastrPageMarginPx,
  fastrSheetPx,
  readFastrDocumentSettings,
} from "./fastr_markdown_blocks.ts";
import {
  type FastrLayoutBlock,
  type FastrLayoutGeometry,
  fastrTocLayoutOf,
  fastrTocPageCuts,
  layoutFastrPages,
} from "./fastr_markdown_pages.ts";
import type { FastrPagedResult } from "./report_fastr_paged.ts";

// The room the editor keeps free at the foot of every page, px
// (LAYOUT_SAFETY_PX in live_preview_extension.tsx: the two must agree).
export const FASTR_LAYOUT_SAFETY_PX = 6;
// A block at least this share of the page area tall offers the layout its
// inner boundaries (INNER_SHARE in live_preview_extension.tsx).
export const FASTR_LAYOUT_INNER_SHARE = 0.8;
// A paragraph that runs on to the next page leaves at least this many rows
// at the foot of one page and carries at least this many over
// (PARA_ORPHANS and PARA_WIDOWS in live_preview_extension.tsx).
export const FASTR_PARA_ORPHANS = 2;
export const FASTR_PARA_WIDOWS = 2;

// The page geometry of a document, from its own settings: what the editor's
// page boxes and the paged sheet are both drawn to.
export function fastrLayoutGeometryOf(body: string): FastrLayoutGeometry {
  const page = readFastrDocumentSettings(body).page;
  const [sheetW, pageH] = fastrSheetPx(page);
  return {
    pageH,
    marginPx: fastrPageMarginPx(page.margin),
    sheetW,
    safety: FASTR_LAYOUT_SAFETY_PX,
  };
}

// The layout blocks of a document, from print's measure of it. Empty when
// the measure carries no layout detail.
export function fastrLayoutBlocksOfPrint(
  measured: FastrPagedResult,
  body: string,
  g: FastrLayoutGeometry = fastrLayoutGeometryOf(body),
): FastrLayoutBlock[] {
  const lines = body.split("\n");
  const regions = fastrLiveRegions(lines);
  const owner = new Map<number, (typeof regions)[number]>();
  for (const r of regions) owner.set(r.startLine, r);
  const area = g.pageH - 2 * g.marginPx - (g.safety ?? 0);
  const blank = (i: number) =>
    i >= 0 && i < lines.length && lines[i].trim().length === 0;
  const measuredBlocks = (measured.blocks ?? [])
    .filter((b) => b.layout !== undefined && b.line >= 0)
    .sort((a, b) => a.line - b.line);
  const out: FastrLayoutBlock[] = [];
  for (let k = 0; k < measuredBlocks.length; k++) {
    const m = measuredBlocks[k];
    const lay = m.layout!;
    const first = out.length === 0;
    const classes = new Set(lay.cls.split(/\s+/).filter((c) => c.length > 0));
    const r = owner.get(m.line);
    const name = r?.fence?.name;
    const attrs = r?.fence?.attrs;
    const fills = fastrBlockFillsPage(name, attrs);
    const prev = out[out.length - 1];
    // A line of space carries the margin of the block under it (print never
    // collapses a margin into a space): the block then stands flush under
    // the space, and takes its whole top margin back when it opens a page.
    const afterSpace = prev?.space === true;
    // A block with no blank line above it carries the gap over it in its own
    // box in the editor (it is the block's, wherever the block stands); under
    // a blank line the gap is the blank line's.
    const touching = !first && !afterSpace && !blank(m.line - 1);
    const gap = first ? 0 : Math.max(0, lay.gap);
    if (afterSpace) prev.height += gap;
    const lead = touching ? gap : 0;
    const space = classes.has("fm-space");
    const pagebreak = name === "pagebreak" || classes.has("fm-pagebreak");
    const isCover = name === "cover" || classes.has("fm-cover");
    let height = m.height + lead;
    let inner: FastrLayoutBlock["inner"];
    let flow = false;
    // A contents longer than a page: cut into page-tall parts as the editor
    // cuts it (fastrTocPageCuts on print's measure of its entries).
    const tocPageBox = area + (g.safety ?? 0) - FASTR_TEMPLATE_SLACK_PX;
    const tocCut = name === "contents" && lay.toc !== undefined
      ? fastrTocPageCuts(lay.toc, tocPageBox)
      : undefined;
    const tocLay = tocCut !== undefined && tocCut.parts.length > 0
      ? fastrTocLayoutOf(m.line, tocCut.parts, tocPageBox, tocCut.lastHeight)
      : undefined;
    if (tocLay !== undefined) {
      height = tocLay.height;
      inner = tocLay.inner;
      flow = true;
    } else if (fills === "cover") {
      // A cover that fills its page is the sheet.
      height = g.pageH;
    } else if (fills === "template") {
      // A page template is its page's content area.
      height = area - FASTR_TEMPLATE_SLACK_PX;
    } else if (pagebreak) {
      height = 0;
    } else if (
      lay.tag === "p" && r === undefined && lay.rows !== undefined &&
      lay.rowHeight !== undefined
    ) {
      // A plain paragraph runs on at a row, orphans and widows kept.
      const rows: NonNullable<FastrLayoutBlock["inner"]> = [];
      for (let q = 0; q < lay.rows; q++) {
        if (q < FASTR_PARA_ORPHANS || lay.rows - q < FASTR_PARA_WIDOWS) {
          continue;
        }
        rows.push({
          line: m.line,
          row: q,
          blockRow: q,
          top: lead + q * lay.rowHeight,
        });
      }
      if (rows.length > 0) {
        inner = rows;
        flow = true;
      }
    } else if (
      !isCover && m.inner !== undefined && m.inner.length > 0 &&
      height > area * FASTR_LAYOUT_INNER_SHARE
    ) {
      inner = m.inner.map((c) => ({ line: c.line, top: c.top + lead }));
    }
    const brk = typeof attrs?.["break"] === "string"
      ? attrs["break"].toLowerCase()
      : "";
    const heading = r === undefined && /^h[1-6]$/.test(lay.tag);
    const mt = pagebreak || isCover || fills === "template" || first
      ? 0
      : lay.marginTop;
    // A list with blank lines inside it (a "loose" list, or an item's second
    // paragraph): the editor's blocks are the runs of non-blank lines, so it
    // may break the list at any of those blank lines, and keeps each run
    // whole. One block for the whole list moved it whole to the next page
    // where the editor left its last item alone on the page after.
    const starts = r === undefined && (lay.tag === "ul" || lay.tag === "ol")
      ? listRunStarts(lay.parts ?? [], blank)
      : [];
    if (starts.length > 0) {
      const tops = [0, ...starts.map((p) => p.top)];
      for (let q = 0; q < tops.length; q++) {
        const next = starts[q];
        const bottom = next === undefined
          ? m.height
          : next.top - Math.max(0, next.above);
        const at = q === 0 ? undefined : starts[q - 1];
        out.push({
          line: at === undefined ? m.line : at.line,
          endLine: at === undefined ? m.line : at.line,
          height: bottom - tops[q] + (q === 0 ? lead : 0),
          gap: at === undefined
            ? (first || afterSpace || touching ? 0 : gap)
            : Math.max(0, at.above),
          heading: false,
          prose: true,
          pagebreak: false,
          breakBefore: false,
          breakAfter: false,
          flow: false,
          topExtra: q === 0 ? Math.max(0, mt - lead) : lay.marginTop,
        });
      }
      continue;
    }
    out.push({
      line: m.line,
      endLine: r?.endLine ?? m.line,
      height,
      gap: first || afterSpace || touching ? 0 : gap,
      heading,
      prose: r === undefined && !heading &&
        (lay.tag === "p" || lay.tag === "ul" || lay.tag === "ol"),
      introduces: r?.kind === "table" || r?.kind === "embed",
      pagebreak,
      breakBefore: brk === "before" || fills === "template" ||
        name === "contents",
      breakAfter: brk === "after" || fills === "template" ||
        name === "contents",
      cover: isCover ? (fills === "cover" ? "fill" : "natural") : undefined,
      inner,
      flow,
      ...(tocLay !== undefined ? { alone: true } : {}),
      repeat: lay.repeat,
      space: space ? true : undefined,
      topExtra: tocLay !== undefined ? 0 : Math.max(0, mt - lead),
    });
  }
  return out;
}

// The contents blocks the editor's rules cut into pages, on print's measure:
// each block's line and the entries that open its pages after the first,
// for print to draw (renderFastrMarkdownToHtml's tocParts).
export function fastrTocCutsOfPrint(
  measured: FastrPagedResult,
  body: string,
): { line: number; parts: number[] }[] {
  const g = fastrLayoutGeometryOf(body);
  const pageBox = g.pageH - 2 * g.marginPx - FASTR_TEMPLATE_SLACK_PX;
  const out: { line: number; parts: number[] }[] = [];
  for (const b of measured.blocks ?? []) {
    const toc = b.layout?.toc;
    if (toc === undefined) continue;
    const { parts } = fastrTocPageCuts(toc, pageBox);
    if (parts.length > 0) out.push({ line: b.line, parts });
  }
  return out;
}

// Where a list's source starts another editor block: its anchored parts with
// a blank source line over them, one per line (the outermost: an item, not
// the paragraph inside it), top to bottom.
function listRunStarts(
  parts: { line: number; top: number; above: number }[],
  blank: (line: number) => boolean,
): { line: number; top: number; above: number }[] {
  const byLine = new Map<
    number,
    { line: number; top: number; above: number }
  >();
  for (const p of parts) {
    if (!blank(p.line - 1) || byLine.has(p.line)) continue;
    byLine.set(p.line, p);
  }
  return [...byLine.values()].sort((a, b) => a.top - b.top);
}

// The pages the editor would give the document: the editor's layout on
// print's measure, or undefined when the measure carries no layout detail
// (a host that asked for heights alone).
export function fastrEditorLayoutOfPrint(
  measured: FastrPagedResult,
  body: string,
): FastrPagedResult | undefined {
  const g = fastrLayoutGeometryOf(body);
  const blocks = fastrLayoutBlocksOfPrint(measured, body, g);
  if (blocks.length === 0) return undefined;
  return layoutFastrPages(blocks, g);
}
