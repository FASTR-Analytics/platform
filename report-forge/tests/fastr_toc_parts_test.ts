// ⚠️  SYNCED FROM report-forge (github.com/NicholasWillmott/report-forge)
// ⚠️  DO NOT EDIT HERE - changes are overwritten on the next sync.
//     Edit the report-forge repo, then run its ./sync.

// Pins a contents block too long for one page: cut into page-tall parts at
// the entries its columns fill to (fastrTocPageCuts), laid out as those
// pages, opening its first page alone (fastrTocLayoutOf + layoutFastrPages),
// drawn as one box per part (renderFastrTocHtml, the compiler's tocParts),
// and cut the same way from print's measure (fastrLayoutBlocksOfPrint,
// fastrTocCutsOfPrint).
//
// Run: deno test -A report-forge/tests/fastr_toc_parts_test.ts

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type FastrLayoutBlock,
  type FastrPagedResult,
  fastrLayoutBlocksOfPrint,
  fastrLayoutGeometryOf,
  fastrTocCuts,
  fastrTocCutsOfPrint,
  fastrTocLayoutOf,
  fastrTocPageCuts,
  layoutFastrPages,
  renderFastrMarkdownToHtml,
  renderFastrTocHtml,
} from "../engine/mod.ts";

const ITEMS = Array.from({ length: 10 }, (_, i) => ({
  level: 1,
  text: `Section ${i + 1}`,
  slug: `s${i + 1}`,
  line: i * 2 + 4,
}));

Deno.test("a contents list is cut where each page's columns fill", () => {
  // Pages 100 tall, 10 of box: 90 a column, 80 on the first under a title.
  const m = { items: Array(20).fill(20), chrome: 10, title: 10, cols: 2 };
  // First page: 4 a column (80), two columns; then 4 a column (90).
  assertEquals(fastrTocPageCuts(m, 100).parts, [8, 16]);
  // One column, no title: 4 to a page.
  assertEquals(
    fastrTocPageCuts({ ...m, cols: 1, title: 0, items: Array(9).fill(20) }, 100)
      .parts,
    [4, 8],
  );
  // A list that fits one page is not cut.
  assertEquals(fastrTocPageCuts({ ...m, items: Array(6).fill(20) }, 100), {
    parts: [],
    lastHeight: 0,
  });
  // Stale cuts drop out: outside the list, out of order, repeated.
  assertEquals(fastrTocCuts(10, [0, 4, 4, 2, 12, 7]), [4, 7]);
});

Deno.test("the parts are pages of their own, the first opened alone", () => {
  const g = { pageH: 400, marginPx: 50, sheetW: 300, safety: 0 };
  const box = 300 - 8;
  const toc = fastrTocLayoutOf(2, [10], box, 120);
  const blocks: FastrLayoutBlock[] = [
    {
      line: 0,
      endLine: 0,
      height: 40,
      gap: 0,
      heading: true,
      pagebreak: false,
      breakBefore: false,
      breakAfter: false,
    },
    {
      line: 2,
      endLine: 2,
      gap: 10,
      heading: false,
      pagebreak: false,
      breakBefore: true,
      breakAfter: true,
      ...toc,
    },
    {
      line: 4,
      endLine: 4,
      height: 30,
      gap: 10,
      heading: false,
      pagebreak: false,
      breakBefore: false,
      breakAfter: false,
    },
  ];
  const laid = layoutFastrPages(blocks, g);
  // The heading stays on page 1 (it does not travel with the contents),
  // the contents opens page 2 and continues on page 3 (row 1: its second
  // part), and the next block starts page 4.
  assertEquals(
    laid.pages.map((p) => [p.firstLine, p.firstRow ?? 0]),
    [[0, 0], [2, 0], [2, 1], [4, 0]],
  );
  // A contents running on is not flagged as an over-long block.
  assertEquals(laid.splits, []);
});

Deno.test("parts are drawn as one box each, the title on the first", () => {
  const html = renderFastrTocHtml(ITEMS, { title: "Contents", parts: [4, 8] });
  assertEquals((html.match(/class="fm-toc__part"/g) ?? []).length, 3);
  assert(/data-toc-part="0"><div class="fm-toc__title">/.test(html));
  assertEquals((html.match(/fm-toc__title/g) ?? []).length, 1);
  // Without parts, the one box it always was.
  assert(!renderFastrTocHtml(ITEMS, { title: "C" }).includes("fm-toc__part"));
  // The compiler takes the cuts by the block's line.
  const body = "# A\n\n:::contents\n\n" +
    ITEMS.map((it) => `# ${it.text}\n`).join("\n");
  const plain = renderFastrMarkdownToHtml(body, { lineAnchors: true });
  assert(!plain.includes("fm-toc--parts"));
  const cut = renderFastrMarkdownToHtml(body, {
    lineAnchors: true,
    tocParts: new Map([[2, [5]]]),
  });
  assertStringIncludes(cut, "fm-toc fm-toc--parts");
  assertEquals((cut.match(/class="fm-toc__part"/g) ?? []).length, 2);
});

Deno.test("print's measure cuts a long contents the editor's way", () => {
  const body = "# Title\n\n:::contents\n\n# Next\n";
  const g = fastrLayoutGeometryOf(body);
  const box = g.pageH - 2 * g.marginPx - 8;
  // Entries tall enough that two columns of them overflow one page.
  const items = Array(60).fill(40);
  const measured: FastrPagedResult = {
    total: 0,
    sheet: { width: 800, height: g.pageH },
    pages: [],
    splits: [],
    blocks: [
      {
        line: 0,
        height: 40,
        layout: { tag: "h1", cls: "", gap: 0, marginTop: 0 },
      },
      {
        line: 2,
        height: 1200,
        layout: {
          tag: "nav",
          cls: "fm-toc",
          gap: 20,
          marginTop: 20,
          toc: { items, chrome: 40, title: 0, cols: 2 },
        },
      },
      {
        line: 4,
        height: 40,
        layout: { tag: "h1", cls: "", gap: 20, marginTop: 20 },
      },
    ],
  };
  const want = fastrTocPageCuts(
    { items, chrome: 40, title: 0, cols: 2 },
    box,
  ).parts;
  assert(want.length > 0);
  assertEquals(fastrTocCutsOfPrint(measured, body), [{
    line: 2,
    parts: want,
  }]);
  const toc = fastrLayoutBlocksOfPrint(measured, body, g).find((b) =>
    b.line === 2
  )!;
  assertEquals(toc.alone, true);
  assertEquals(toc.inner?.map((c) => c.row), want.map((_, j) => j + 1));
});
