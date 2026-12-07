// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  fastrPageStartLines,
  fastrParagraphSplits,
} from "../engine/fastr_markdown_pages.ts";
import {
  FASTR_LAYOUT_SAFETY_PX,
  fastrEditorLayoutOfPrint,
  fastrLayoutBlocksOfPrint,
  fastrLayoutGeometryOf,
} from "../engine/fastr_print_layout.ts";
import { fastrPageMapText } from "../engine/fastr_report_page_map.ts";
import type {
  FastrPagedBlock,
  FastrPagedResult,
} from "../engine/report_fastr_paged.ts";

// A measure-only run with layout detail: blocks alone.
const measured = (blocks: FastrPagedBlock[]): FastrPagedResult => ({
  total: 0,
  sheet: { width: 0, height: 0 },
  pages: [],
  splits: [],
  blocks,
});
const p = (
  line: number,
  rows: number,
  gap: number,
  extra: Partial<FastrPagedBlock["layout"]> = {},
): FastrPagedBlock => ({
  line,
  height: rows * 24,
  layout: {
    tag: "p",
    cls: "",
    gap,
    marginTop: 0,
    rows,
    rowHeight: 24,
    ...extra,
  },
});

Deno.test("the geometry is the document's own sheet, with the editor's safety", () => {
  const g = fastrLayoutGeometryOf("# A4 portrait\n");
  assertEquals([g.pageH, g.marginPx, g.sheetW], [1123, 68, 794]);
  assertEquals(g.safety, FASTR_LAYOUT_SAFETY_PX);
});

Deno.test("a measure without layout detail lays nothing out", () => {
  assertEquals(
    fastrEditorLayoutOfPrint(measured([{ line: 0, height: 40 }]), "Text\n"),
    undefined,
  );
});

Deno.test("blocks are put together the way the editor puts its own", () => {
  const body = [
    "## Heading", // 0
    "Lead-in straight under its heading.", // 1: no blank line above
    "", // 2
    "", // 3: a line of space
    "A paragraph after a line of space.", // 4
    "", // 5
    "![A chart](figure:f1)", // 6
    "", // 7
    ":::page{layout=findings}", // 8
    "# Template",
    ":::", // 10
  ].join("\n");
  const blocks = fastrLayoutBlocksOfPrint(
    measured([
      {
        line: 0,
        height: 30,
        layout: { tag: "h2", cls: "fm-top", gap: 0, marginTop: 40 },
      },
      p(1, 2, 10),
      {
        line: 3,
        height: 24,
        layout: { tag: "div", cls: "fm-space", gap: 16, marginTop: 0 },
      },
      p(4, 6, 12),
      {
        line: 6,
        height: 300,
        layout: { tag: "figure", cls: "fm-figure", gap: 26, marginTop: 26 },
      },
      {
        line: 8,
        height: 700,
        layout: { tag: "section", cls: "fm-tpl", gap: 26, marginTop: 0 },
      },
    ]),
    body,
  );
  const [h, lead, space, para, fig, tpl] = blocks;
  // The document's first block: no gap, no top margin kept.
  assertEquals([h.heading, h.gap, h.topExtra], [true, 0, 0]);
  // No blank line above: the gap is in the block's own box, and its rows
  // are counted from under it. Two rows cannot be split (2 and 2).
  assertEquals([lead.height, lead.gap, lead.prose], [48 + 10, 0, true]);
  assertEquals(lead.flow, false);
  // A line of space carries the next block's margin; the block stands flush.
  assertEquals([space.space, space.gap, space.height], [true, 16, 24 + 12]);
  assertEquals([para.gap, para.height], [0, 144]);
  // Six rows: a page may open on row 2, 3 or 4.
  assertEquals(para.inner?.map((c) => c.blockRow), [2, 3, 4]);
  assertEquals(para.inner?.[0].top, 48);
  assertEquals(para.flow, true);
  // A figure is what a section's opening introduces; print keeps its whole
  // top margin when it opens a page.
  assertEquals([fig.introduces, fig.gap, fig.topExtra], [true, 26, 26]);
  // A page template is a page of its own, its content area less the slack.
  assertEquals([tpl.breakBefore, tpl.breakAfter], [true, true]);
  assertEquals(tpl.height, 1123 - 2 * 68 - FASTR_LAYOUT_SAFETY_PX - 8);
});

Deno.test("a paragraph runs on to the next page where print alone would move it whole", () => {
  // 30 rows, then 20 rows: 720 + 16 + 480 = 1216 against 981 of room. Print
  // moves the second paragraph whole; the editor's rules start it on page 1
  // and open page 2 inside it, on the row that no longer fits.
  const body = ["First.", "", "Second."].join("\n");
  const laid = fastrEditorLayoutOfPrint(
    measured([p(0, 30, 0), p(2, 20, 16)]),
    body,
  )!;
  assertEquals(laid.total, 2);
  assertEquals(fastrPageStartLines(laid), []);
  // 981 - 720 - 16 = 245 of room: ten rows (240) stay, row 10 opens page 2.
  assertEquals(fastrParagraphSplits(laid), [{ line: 2, rows: [10] }]);
});

Deno.test("a page keeps the editor's safety free at its foot", () => {
  // 984px of blocks fits print's 987 and not the editor's 981.
  const body = ["## A", "", "## B", "", "## C"].join("\n");
  const head = (
    line: number,
    height: number,
    gap: number,
  ): FastrPagedBlock => ({
    line,
    height,
    layout: { tag: "pre", cls: "", gap, marginTop: 0 },
  });
  const laid = fastrEditorLayoutOfPrint(
    measured([head(0, 480, 0), head(2, 480, 12), head(4, 12, 12)]),
    body,
  )!;
  assertEquals(fastrPageStartLines(laid), [4]);
});

Deno.test("the page map gives a paragraph that runs on to each page it stands on", () => {
  const body = [
    "First paragraph of the report.", // 0
    "",
    "Second paragraph, which runs on.", // 2
    "",
    "Third paragraph.", // 4
  ].join("\n");
  // Forced to the split: page 2 opens on 240px of the second paragraph.
  const result: FastrPagedResult = {
    total: 2,
    sheet: { width: 794, height: 1123 },
    pages: [
      {
        number: 1,
        firstLine: 0,
        lines: [0, 2],
        cover: false,
        flushTop: false,
        contentHeight: 976,
      },
      {
        number: 2,
        firstLine: 4,
        lines: [4],
        cover: false,
        flushTop: false,
        contentHeight: 300,
        carried: 240,
      },
    ],
    splits: [],
    blocks: [
      { line: 0, height: 720 },
      { line: 2, height: 480 },
      { line: 4, height: 44 },
    ],
  };
  const text = fastrPageMapText(result, body);
  // Page 1 holds 240 of the paragraph's 480 (24% of 987), page 2 the rest.
  assertStringIncludes(
    text,
    ' 24%  paragraph "Second paragraph, which runs on." (5 words), runs on to page 2',
  );
  assertStringIncludes(
    text,
    ' 24%  paragraph continued from page 1 ("Second paragraph, which runs on." (5 words))',
  );
});

Deno.test("the page map survives a page that holds only a paragraph's tail", () => {
  const body = [
    "A long paragraph.", // 0
    "",
    ":::page{layout=findings}", // 2
    "# Findings",
    ":::",
  ].join("\n");
  const result: FastrPagedResult = {
    total: 3,
    sheet: { width: 794, height: 1123 },
    pages: [
      {
        number: 1,
        firstLine: 0,
        lines: [0],
        cover: false,
        flushTop: false,
        contentHeight: 970,
      },
      {
        number: 2,
        firstLine: undefined,
        lines: [],
        cover: false,
        flushTop: false,
        contentHeight: 74,
        carried: 74,
      },
      {
        number: 3,
        firstLine: 2,
        lines: [2],
        cover: false,
        flushTop: false,
        contentHeight: 979,
        templateFill: 1,
      },
    ],
    splits: [],
    blocks: [{ line: 0, height: 1044 }, { line: 2, height: 979 }],
  };
  const text = fastrPageMapText(result, body);
  // Page 1 keeps its own paragraph, less what ran on; page 2 owns no line.
  assertStringIncludes(text, "Page 1 of 3: 98% full");
  assertStringIncludes(text, "runs on to page 2");
  assertStringIncludes(
    text,
    "Page 2 of 3: 7% full, ends at a page break, SPILL",
  );
  assertStringIncludes(text, "paragraph continued from page 1");
  assertStringIncludes(text, "Page 3 of 3 (last)");
});

Deno.test("a short page names the figure its section's opening moved for", () => {
  const body = [
    "Opening paragraph of the report.", // 0
    "",
    "## Completeness", // 2
    "",
    "A short lead-in.", // 4
    "",
    "![Reporting completeness by region](figure:f1)", // 6
  ].join("\n");
  const result: FastrPagedResult = {
    total: 2,
    sheet: { width: 794, height: 1123 },
    pages: [
      {
        number: 1,
        firstLine: 0,
        lines: [0],
        cover: false,
        flushTop: false,
        contentHeight: 500,
      },
      {
        number: 2,
        firstLine: 2,
        lines: [2, 4, 6],
        cover: false,
        flushTop: false,
        contentHeight: 900,
      },
    ],
    splits: [],
    blocks: [
      { line: 0, height: 500 },
      { line: 2, height: 40 },
      { line: 4, height: 60 },
      { line: 6, height: 700 },
    ],
  };
  const text = fastrPageMapText(result, body);
  assertStringIncludes(
    text,
    'moved whole to page 2: figure "Reporting completeness by region" (71%), with the heading "Completeness" and its lead-in above it',
  );
});

// A numbered list whose items stand apart (a blank line between them) is one
// <ol> to print and one block per item to the editor, which may break
// between items. Taken as one block, the check moved the whole list to the
// next page where the editor left its last item alone on the page after.
Deno.test("a list with blank lines between its items is the editor's blocks, one per run", () => {
  const body = [
    "# Recommendations", // 0
    "",
    "1. First", // 2
    "",
    "2. Second", // 4
    "3. Third, tight under the second", // 5
    "",
    "4. Fourth", // 7
    "",
  ].join("\n");
  const list: FastrPagedBlock = {
    line: 2,
    height: 100 + 16 + 150 + 16 + 80,
    layout: {
      tag: "ol",
      cls: "",
      gap: 14,
      marginTop: 4,
      parts: [
        // The item and the paragraph inside it share a line: the item leads.
        { line: 4, top: 116, above: 16 },
        { line: 5, top: 191, above: 0 },
        { line: 7, top: 282, above: 16 },
      ],
    },
  };
  const blocks = fastrLayoutBlocksOfPrint(
    measured([
      {
        line: 0,
        height: 40,
        layout: { tag: "h1", cls: "", gap: 0, marginTop: 0 },
      },
      list,
    ]),
    body,
  );
  assertEquals(
    blocks.slice(1).map((b) => [b.line, b.height, b.gap, b.topExtra]),
    [
      [2, 100, 14, 4],
      // Items 2 and 3 touch in the source: one block.
      [4, 150, 16, 4],
      [7, 80, 16, 4],
    ],
  );
  // A tight list stays one block.
  const tight = fastrLayoutBlocksOfPrint(
    measured([{
      line: 0,
      height: 90,
      layout: {
        tag: "ul",
        cls: "",
        gap: 0,
        marginTop: 4,
        parts: [{ line: 1, top: 30, above: 0 }, { line: 2, top: 60, above: 0 }],
      },
    }]),
    "- a\n- b\n- c\n",
  );
  assertEquals(tight.length, 1);
});
