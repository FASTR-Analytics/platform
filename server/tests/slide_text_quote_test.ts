// A markdown quote holds blocks (paragraphs, lists, headings, quotes), each
// measured and drawn inside it by panther. The canvas slide editor maps every
// drawn char of a quoted block to its source offset, and draws the caret and
// the selection from where panther places that char: a wrong map or a wrong
// placement paints the caret on another glyph. Each page is measured under
// the formula canvas, so no font is loaded.
//
//   deno test -A --no-check server/tests/slide_text_quote_test.ts

import { assertAlmostEquals, assertEquals } from "@std/assert";
import {
  Coordinates,
  type CoordinatesOptions,
  MarkdownRenderer,
  type MarkdownRendererInput,
  type MeasuredText,
  type ParsedMarkdownItem,
  parseMarkdown,
  RectCoordsDims,
} from "@timroberton/panther";
import {
  analyzeSlideMarkdown,
  buildSlideTextGeometry,
  caretAt,
  offsetAt,
  selectionRects,
  SLIDE_EMPTY_ITEM_PLACEHOLDER,
  slideBackspace,
  slideInsertText,
  slideRenderMarkdown,
  slideSourceFromRender,
  SRC_VISIBLE,
} from "lib";
import { formulaRenderContext } from "./_formula_canvas.ts";

type QuoteCase = {
  src: string;
  units: { path: number[]; text: string }[];
  kinds: string;
};

// Every word is unique in its text, so a drawn run is found in the source by
// its text.
const CASES: QuoteCase[] = [
  {
    src: "Intro\n\n> alpha beta\n>\n> gamma delta",
    units: [
      { path: [0], text: "Intro" },
      { path: [1, 0], text: "alpha beta" },
      { path: [1, 1], text: "gamma delta" },
    ],
    kinds: "11111" + "00" + "00" + "1111111111" + "00000" + "11111111111",
  },
  {
    src: "> - one\n> - two",
    units: [
      { path: [0, 0], text: "one" },
      { path: [0, 1], text: "two" },
    ],
    kinds: "0000111" + "0" + "0000111",
  },
  {
    src: "> # heading\n> > inner words",
    units: [
      { path: [0, 0], text: "heading" },
      { path: [0, 1, 0], text: "inner words" },
    ],
    kinds: "0000" + "1111111" + "0" + "0000" + "11111111111",
  },
];

Deno.test("a quoted block's source offset maps to its drawn char and back", () => {
  for (const { src, units, kinds } of CASES) {
    const an = analyzeSlideMarkdown(src);
    assertEquals(an.editable, true, src);
    assertEquals(
      an.units.map((u) => ({ path: u.path, text: u.text })),
      units,
      src,
    );
    assertEquals([...an.kind].join(""), kinds, src);
    const visible = [...an.kind].flatMap((k, s) =>
      k === SRC_VISIBLE ? [s] : []
    );
    assertEquals(an.units.flatMap((u) => u.toSrc), visible, src);
    for (const u of an.units) {
      [...u.text].forEach((ch, k) => assertEquals(src[u.toSrc[k]], ch, src));
    }
  }
});

Deno.test("backspace at a quoted block's start takes its innermost marker first", () => {
  const bs = (src: string, caret: number) => {
    const r = slideBackspace(analyzeSlideMarkdown(src), caret)!;
    const [c] = r.changes;
    return {
      doc: src.slice(0, c.from) + c.insert + src.slice(c.to),
      caret: r.anchor,
    };
  };
  assertEquals(bs("> - one", 4), { doc: "> one", caret: 2 });
  assertEquals(bs("> 1. one", 5), { doc: "> one", caret: 2 });
  assertEquals(bs("> # heading", 4), { doc: "> heading", caret: 2 });
  assertEquals(bs("> > inner", 4), { doc: "> inner", caret: 2 });
  assertEquals(bs("> quote", 2), { doc: "quote", caret: 0 });
  assertEquals(bs("- item", 2), { doc: "item", caret: 0 });
});

const P = SLIDE_EMPTY_ITEM_PLACEHOLDER;

function innermostItems(items: ParsedMarkdownItem[]): string[] {
  return items.length === 1 && items[0].type === "blockquote"
    ? innermostItems(items[0].items)
    : items.map((i) => i.type);
}

Deno.test("an empty quoted item is drawn, and its source comes back", () => {
  for (
    const src of [
      "> - a\n> - ",
      "> 1. a\n> 2. ",
      ">- a\n>- ",
      "> > - a\n> > - ",
      // Without its placeholder, the indented empty item made "a" a setext
      // heading.
      "> - a\n>   - ",
    ]
  ) {
    assertEquals(slideRenderMarkdown(src), src + P, src);
    assertEquals(slideSourceFromRender(src + P), src, src);
    assertEquals(
      innermostItems(parseMarkdown(src + P).items),
      ["list-item", "list-item"],
      src,
    );
  }
});

Deno.test("an empty item markdown-it reads as code gets no placeholder", () => {
  for (
    const code of [
      // A quoted fence.
      "> ```\n> - \n> ```",
      // A fence outside a quote, holding a quoted fence's line as code.
      "```\n> ```\n> - \n```",
      // A quoted fence ends where its quote ends.
      "> ```\n> - \n",
      // Indented code blocks.
      "a\n\n    - ",
      "> a\n>\n>     - ",
    ]
  ) {
    const src = code + "\n> - a\n> - ";
    assertEquals(slideRenderMarkdown(src), src + P, src);
  }
});

Deno.test("an empty item is code or not as markdown-it reads it with the placeholders in", () => {
  // Read without them, the last line is a setext underline, then an indented
  // code block twice.
  for (const src of ["a\n- \n    - ", "- \n\n    - ", "> - \n>\n>     - "]) {
    assertEquals(
      slideRenderMarkdown(src),
      src.split("\n").map((l) => /- $/.test(l) ? l + P : l).join("\n"),
      src,
    );
  }
});

Deno.test("five spaces after an empty item's marker still draw its bullet, its placeholder where its text starts", () => {
  // At the line's end, the placeholder would be an indented code block.
  for (
    const [src, render] of [
      ["-     ", "- " + P + "    "],
      ["1.      ", "1. " + P + "     "],
      ["> - a\n>     -     ", "> - a\n>     - " + P + "    "],
      ["-     \n\n    - ", "- " + P + "    \n\n    - " + P],
    ]
  ) {
    assertEquals(slideRenderMarkdown(src), render, src);
    assertEquals(slideSourceFromRender(render), src, src);
    assertEquals(
      innermostItems(parseMarkdown(render).items).every((t) =>
        t === "list-item"
      ),
      true,
      src,
    );
  }
  const an = analyzeSlideMarkdown("-     ");
  assertEquals(an.units.map((u) => u.emptyAt), [2]);
  assertEquals(slideInsertText(an, 2, "x"), {
    changes: [{ from: 2, to: 2, insert: "x" }],
    anchor: 3,
    head: 3,
  });
});

Deno.test("a zero-width space pasted after a bullet comes back from what panther draws", () => {
  for (const src of ["- " + P, "> - " + P, "> - a\n> - " + P + P]) {
    assertEquals(slideRenderMarkdown(src), src + P, src);
    assertEquals(slideSourceFromRender(src + P), src, src);
  }
});

type DrawnRun = { text: string; x: number; y: number; mText: MeasuredText };

// The runs panther draws for a markdown text, where it draws them.
function drawnRuns(
  bounds: RectCoordsDims,
  input: MarkdownRendererInput,
): DrawnRun[] {
  const rc = formulaRenderContext();
  const runs: DrawnRun[] = [];
  const recorder = new Proxy(rc, {
    get(target, key) {
      if (key === "mText") return target.mText.bind(target);
      if (key === "rText") {
        return (mText: MeasuredText, at: CoordinatesOptions) => {
          const c = new Coordinates(at);
          runs.push({
            text: mText.lines[0]?.text ?? "",
            x: c.x(),
            y: c.y(),
            mText,
          });
        };
      }
      return () => {};
    },
  });
  MarkdownRenderer.render(
    recorder,
    MarkdownRenderer.measure(rc, bounds, input),
  );
  return runs;
}

Deno.test("a caret on a quoted char lands where panther draws that char", () => {
  const rc = formulaRenderContext();
  const bounds = new RectCoordsDims({ x: 100, y: 50, w: 800, h: 600 });
  for (const { src, units } of CASES) {
    const input = { markdown: slideRenderMarkdown(src) };
    const g = buildSlideTextGeometry(rc, bounds, input);
    assertEquals(g.editable, true, src);
    const words = units.flatMap((u) => u.text.split(" "));
    const runs = drawnRuns(bounds, input).filter((r) => words.includes(r.text));
    assertEquals(runs.map((r) => r.text), words, src);
    for (const run of runs) {
      const from = src.indexOf(run.text);
      const top = run.y;
      const bottom = run.y + run.mText.dims.h();
      [...run.text].forEach((_, k) => {
        const x = run.x +
          rc.mText(run.text.slice(0, k), run.mText.ti, Infinity).dims.w();
        const caret = caretAt(g, from + k);
        const at = `${JSON.stringify(src)} at ${from + k}`;
        assertAlmostEquals(caret.x, x, 1e-6, at);
        assertAlmostEquals(caret.top, top, 1e-6, at);
        assertAlmostEquals(caret.bottom, bottom, 1e-6, at);
        assertEquals(offsetAt(g, x, (top + bottom) / 2), from + k, at);
      });
      const [rect, ...more] = selectionRects(g, from, from + run.text.length);
      assertEquals(more, [], src);
      assertAlmostEquals(rect.x, run.x, 1e-6, src);
      assertAlmostEquals(rect.w, run.mText.dims.w(), 1e-6, src);
      assertAlmostEquals(rect.y, top, 1e-6, src);
      assertAlmostEquals(rect.h, bottom - top, 1e-6, src);
    }
  }
});

Deno.test("backspace that empties a quoted item keeps its bullet, with the caret where its text goes", () => {
  const src = "> - a\n> - b";
  const r = slideBackspace(analyzeSlideMarkdown(src), 11)!;
  const [c] = r.changes;
  const doc = src.slice(0, c.from) + c.insert + src.slice(c.to);
  assertEquals({ doc, caret: r.anchor }, { doc: "> - a\n> - ", caret: 10 });
  assertEquals(
    analyzeSlideMarkdown(doc).units.map((u) => ({
      path: u.path,
      emptyAt: u.emptyAt,
    })),
    [{ path: [0, 0], emptyAt: undefined }, { path: [0, 1], emptyAt: 10 }],
  );

  const rc = formulaRenderContext();
  const bounds = new RectCoordsDims({ x: 100, y: 50, w: 800, h: 600 });
  const input = { markdown: slideRenderMarkdown(doc) };
  const g = buildSlideTextGeometry(rc, bounds, input);
  assertEquals(g.editable, true);
  const runs = drawnRuns(bounds, input);
  assertEquals(runs.filter((run) => run.text === "•").length, 2);
  const [empty, ...more] = runs.filter((run) => run.text === P);
  assertEquals(more, []);
  const top = empty.y;
  const bottom = empty.y + empty.mText.dims.h();
  const caret = caretAt(g, 10);
  assertAlmostEquals(caret.x, empty.x, 1e-6);
  assertAlmostEquals(caret.top, top, 1e-6);
  assertAlmostEquals(caret.bottom, bottom, 1e-6);
  assertEquals(offsetAt(g, empty.x, (top + bottom) / 2), 10);
});
