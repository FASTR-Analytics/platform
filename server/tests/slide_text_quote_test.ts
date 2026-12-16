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
  RectCoordsDims,
} from "@timroberton/panther";
import {
  analyzeSlideMarkdown,
  buildSlideTextGeometry,
  caretAt,
  offsetAt,
  selectionRects,
  slideBackspace,
  slideRenderMarkdown,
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
