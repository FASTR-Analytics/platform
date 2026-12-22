// A text block holds blocks, and its quotes and list items hold more, each
// measured and placed by panther. The canvas slide editor draws the caret and
// the selection where panther places the char a source offset draws: a wrong
// placement paints the caret on another glyph. Each page is measured under the
// formula canvas, so no font is loaded.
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
  assignRunsToUnit,
  buildSlideTextGeometry,
  caretAt,
  offsetAt,
  selectionRects,
} from "lib";
import { formulaRenderContext } from "./_formula_canvas.ts";

const BOUNDS = new RectCoordsDims({ x: 100, y: 50, w: 800, h: 600 });

// Every word is unique in its text, so a drawn run is found in the source by
// its text.
const CASES: { src: string; words: string[] }[] = [
  {
    src: "Intro\n\n> alpha beta\n>\n> gamma delta",
    words: ["Intro", "alpha", "beta", "gamma", "delta"],
  },
  { src: "> - one\n> - two", words: ["one", "two"] },
  {
    src: "> # heading\n> > inner words",
    words: ["heading", "inner", "words"],
  },
  {
    src: "1. first\n   - nested\n\n   after\n2. > quoted",
    words: ["first", "nested", "after", "quoted"],
  },
];

type DrawnRun = { text: string; x: number; y: number; mText: MeasuredText };

// The runs panther draws for a markdown text, where it draws them.
function drawnRuns(input: MarkdownRendererInput): DrawnRun[] {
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
    MarkdownRenderer.measure(rc, BOUNDS, input),
  );
  return runs;
}

Deno.test("a caret on a held char lands where panther draws that char", () => {
  const rc = formulaRenderContext();
  for (const { src, words } of CASES) {
    const input = { markdown: src };
    const g = buildSlideTextGeometry(rc, BOUNDS, input);
    assertEquals(g.editable, true, src);
    const runs = drawnRuns(input).filter((r) => words.includes(r.text));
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

Deno.test("a caret in an empty item, quote or heading is where its text goes", () => {
  for (const src of ["> - a\n> - ", "a\n\n- ", "- a\n\n  1. ", "> ", "# "]) {
    const caret = caretAt(
      buildSlideTextGeometry(formulaRenderContext(), BOUNDS, { markdown: src }),
      src.length,
    );
    const typed = drawnRuns({ markdown: src + "x" })
      .find((run) => run.text === "x")!;
    assertAlmostEquals(caret.x, typed.x, 1e-6, src);
    assertAlmostEquals(caret.top, typed.y, 1e-6, src);
    assertAlmostEquals(
      caret.bottom,
      typed.y + typed.mText.dims.h(),
      1e-6,
      src,
    );
  }
});

Deno.test("measured runs are assigned their span of the unit's chars", () => {
  // Wrapped as panther would: the space at the wrap point has no run, and a
  // whitespace run is drawn as ONE space.
  assertEquals(
    assignRunsToUnit([..."hello  big world"], [
      ["hello", " ", "big"],
      ["world"],
    ]),
    [
      [
        { start: 0, end: 5, isSpace: false },
        { start: 5, end: 7, isSpace: true },
        { start: 7, end: 10, isSpace: false },
      ],
      [{ start: 11, end: 16, isSpace: false }],
    ],
  );
  // A break starts a new line with no run of its own.
  assertEquals(assignRunsToUnit([..."a\nb"], [["a"], ["b"]]), [
    [{ start: 0, end: 1, isSpace: false }],
    [{ start: 2, end: 3, isSpace: false }],
  ]);
  // An emoji is one char.
  assertEquals(assignRunsToUnit([..."😀 b"], [["😀", " ", "b"]]), [[
    { start: 0, end: 1, isSpace: false },
    { start: 1, end: 2, isSpace: true },
    { start: 2, end: 3, isSpace: false },
  ]]);
});
