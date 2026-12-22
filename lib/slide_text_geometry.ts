// Caret geometry for text edited ON the slide canvas.
//
// panther draws a text block with MarkdownRenderer.measureAndRender(rc,
// node.contentRcd, node.data) and keeps nothing afterwards. Re-running the
// public MarkdownRenderer.measure on the same (contentRcd, data) is
// deterministic, so it returns exactly the lines and runs on screen; the run
// placement below mirrors panther's placeRuns (formatted_text.ts). The source
// each drawn char comes from is panther's mapMarkdownSource of the same text.
//
// Everything here is in page DU (the same space as the measured page and the
// hit regions); the overlay converts to screen pixels. The canvas a block is
// measured on is the caller's, so this is DOM-free and pinned by
// server/tests/slide_text_quote_test.ts.

import { mapMarkdownSource, MarkdownRenderer } from "@timroberton/panther";
import type {
  MarkdownRendererInput,
  MarkdownSourceMap,
  MarkdownTextUnit,
  MeasuredFormattedLine,
  MeasuredFormattedText,
  MeasuredMarkdownBlock,
  MeasuredMarkdownEmptyLine,
  MeasuredText,
  RectCoordsDims,
  RenderContext,
} from "@timroberton/panther";

export type DuRect = { x: number; y: number; w: number; h: number };

type CaretStop = { src: number; x: number; line: number };

type VisualLine = {
  top: number;
  bottom: number;
  caretTop: number;
  caretBottom: number;
  /** Width of a space in this line's base font: where a caret after typed
   *  but not-yet-drawn spaces goes (markdown trims trailing whitespace and
   *  panther collapses whitespace runs, so those spaces have no glyph). */
  spaceW: number;
};

// One drawn char (or one drawn space standing for a whitespace run): the
// source range it covers and its horizontal extent.
type CharBox = {
  from: number;
  to: number;
  x0: number;
  x1: number;
  line: number;
};

export type TextGeometry = {
  kind: "markdown" | "plain";
  /** The source text this geometry was measured from. */
  source: string;
  /** The drawn text matches `source`: false while the canvas has not yet
   *  re-rendered the latest keystroke (a title's primitive is measured from
   *  the working slide, not from `source`). */
  inSync: boolean;
  editable: boolean;
  /** Of a text block's `source`. */
  sourceMap?: MarkdownSourceMap;
  /** The block's (or title's) rectangle: outline + pointer capture. */
  bounds: DuRect;
  lines: VisualLine[];
  /** Sorted by src; a src can appear twice (a wrapped trailing space). */
  stops: CaretStop[];
  boxes: CharBox[];
  /** Where a caret on a line with no text sits (empty block, typed newline). */
  emptyLine: {
    x: number;
    top: number;
    caretTop: number;
    caretBottom: number;
    height: number;
    spaceW: number;
  };
};

export type CaretBox = { x: number; top: number; bottom: number };

// ── Markdown blocks ─────────────────────────────────────────────────────────

// Where panther measured and placed a text: a paragraph, a heading, or the line
// of an empty item or quote.
type PlacedText = Pick<
  MeasuredMarkdownEmptyLine,
  "mFormattedText" | "position"
>;

// The text at a path of a source map: a block's index, then an item's or a
// quoted block's, down to the text.
function placedTextAt(
  blocks: MeasuredMarkdownBlock[],
  [index, ...inBlock]: number[],
): PlacedText {
  const block = blocks[index];
  switch (block.type) {
    case "paragraph":
    case "heading":
      return block;
    case "blockquote":
      return heldTextAt(block, inBlock);
    case "list": {
      const [item, ...inItem] = inBlock;
      return heldTextAt(block.items[item], inItem);
    }
    default:
      throw new Error(`A ${block.type} holds no text`);
  }
}

function heldTextAt(
  { blocks, emptyLine }: {
    blocks: MeasuredMarkdownBlock[];
    emptyLine?: MeasuredMarkdownEmptyLine;
  },
  path: number[],
): PlacedText {
  return emptyLine ?? placedTextAt(blocks, path);
}

function lineLeft(
  mft: MeasuredFormattedText,
  x: number,
  totalWidth: number,
): number {
  return mft.alignH === "left"
    ? x
    : mft.alignH === "right"
    ? x + mft.maxWidth - totalWidth
    : x + (mft.maxWidth - totalWidth) / 2;
}

function lineHeight({ baseStyle }: MeasuredFormattedText): number {
  return baseStyle.fontSize * baseStyle.lineHeight;
}

// `space` is a space in the text's own style: a line with no run is as high.
function toVisualLine(
  { mFormattedText, position }: PlacedText,
  line: MeasuredFormattedLine,
  space: MeasuredText,
): VisualLine {
  const drawn = line.runs.length ? line.runs.map((r) => r.mText) : [space];
  const descent = Math.max(
    ...drawn.map((mText) => mText.dims.h() - (mText.lines[0]?.y ?? 0)),
  );
  const top = position.y() + line.y;
  return {
    top,
    bottom: top + lineHeight(mFormattedText),
    caretTop: top,
    caretBottom: top + line.maxBaseline + descent,
    spaceW: space.dims.w(),
  };
}

function measureSpace(rc: RenderContext, text: PlacedText): MeasuredText {
  return rc.mText(" ", text.mFormattedText.baseStyle, 99999);
}

export type RunSpan = {
  /** [start, end) in the unit's chars. */
  start: number;
  end: number;
  /** panther draws any whitespace run as ONE space. */
  isSpace: boolean;
};

/** The chars of a unit each measured run draws, by the run's drawn text, line
 *  by line. Mirrors panther's measureFormattedText: words are drawn as they
 *  are, a whitespace run as a single " ", and a break, or whitespace dropped
 *  at a wrap point or a line start, has no run at all. */
export function assignRunsToUnit(
  chars: string[],
  lines: string[][],
): RunSpan[][] {
  const isSpaceAt = (i: number) => chars[i] !== "\n" && /\s/.test(chars[i]);
  let at = 0;
  return lines.map((runs) =>
    runs.map((run): RunSpan => {
      const isSpace = run.trim() === "";
      while (
        at < chars.length && (chars[at] === "\n" || !isSpace && isSpaceAt(at))
      ) at++;
      const start = at;
      if (isSpace) {
        while (at < chars.length && isSpaceAt(at)) at++;
      } else {
        at += [...run].length;
      }
      return { start, end: at, isSpace };
    })
  );
}

function addUnit(
  g: TextGeometry,
  rc: RenderContext,
  { chars, to: unitEnd }: MarkdownTextUnit,
  text: PlacedText,
): void {
  const { mFormattedText } = text;
  const space = measureSpace(rc, text);
  const spans = assignRunsToUnit(
    chars.map(({ char }) => char),
    mFormattedText.lines.map((l) =>
      l.runs.map((r) => r.mText.lines[0]?.text ?? "")
    ),
  );
  let drawnEnd = 0;
  mFormattedText.lines.forEach((measuredLine, li) => {
    const left = lineLeft(
      mFormattedText,
      text.position.x(),
      measuredLine.totalWidth,
    );
    const line = g.lines.length;
    g.lines.push(toVisualLine(text, measuredLine, space));

    if (!measuredLine.runs.length) {
      // An empty text's line, or one made by a break: the caret sits after
      // that break.
      const start = 1 +
        chars.findIndex(({ char }, i) => i >= drawnEnd && char === "\n");
      g.stops.push({ src: chars[start]?.from ?? unitEnd, x: left, line });
      drawnEnd = start;
      return;
    }

    measuredLine.runs.forEach((run, ri) => {
      const { start, end, isSpace } = spans[li][ri];
      drawnEnd = end;
      // The space of a run whose whitespace the run before it drew.
      if (start === end) return;
      const textX = left + run.x + (run.background?.paddingLeft ?? 0);
      const addBox = (from: number, to: number, x0: number, x1: number) =>
        g.boxes.push({ from, to, x0: textX + x0, x1: textX + x1, line });
      const addStop = (src: number, x: number) =>
        g.stops.push({ src, x: textX + x, line });
      const width = run.mText.dims.w();
      if (isSpace) {
        const { from } = chars[start];
        const { to } = chars[end - 1];
        addStop(from, 0);
        addStop(to, width);
        addBox(from, to, 0, width);
        return;
      }
      let drawn = "";
      let x0 = 0;
      for (let i = start; i < end; i++) {
        const { char, from, to } = chars[i];
        drawn += char;
        const x1 = i === end - 1
          ? width
          : rc.mText(drawn, run.mText.ti, 99999).dims.w();
        // Chars drawn from one piece of source (an entity, a decoded url) have
        // a place for the caret before the first and after the last alone.
        if (chars[i - 1]?.from !== from) addStop(from, x0);
        if (chars[i + 1]?.to !== to) addStop(to, x1);
        addBox(from, to, x0, x1);
        x0 = x1;
      }
    });
  });
}

/** Sorts a geometry's stops by source offset, then visual order, and drops
 *  exact duplicates. */
export function finalizeTextGeometry(g: TextGeometry): TextGeometry {
  g.stops.sort((a, b) => a.src - b.src || a.line - b.line || a.x - b.x);
  g.stops = g.stops.filter((s, i, arr) => {
    const p = arr[i - 1];
    return !p || p.src !== s.src || p.line !== s.line ||
      Math.abs(p.x - s.x) > 0.01;
  });
  return g;
}

/** Geometry of a slide text block drawn by MarkdownRenderer into `bounds`,
 *  measured on `rc`. */
export function buildSlideTextGeometry(
  rc: RenderContext,
  bounds: RectCoordsDims,
  input: MarkdownRendererInput,
): TextGeometry {
  const measured = MarkdownRenderer.measure(rc, bounds, input);
  const sourceMap = mapMarkdownSource(input.markdown);

  // A one-letter block in the same style gives the metrics of an empty line.
  const probe = placedTextAt(
    MarkdownRenderer.measure(rc, bounds, { ...input, markdown: "X" }).blocks,
    [0],
  );
  const { top, caretTop, caretBottom, spaceW } = toVisualLine(
    probe,
    probe.mFormattedText.lines[0],
    measureSpace(rc, probe),
  );

  const g: TextGeometry = {
    kind: "markdown",
    source: input.markdown,
    inSync: true,
    editable: sourceMap.editable,
    sourceMap,
    bounds: { x: bounds.x(), y: bounds.y(), w: bounds.w(), h: bounds.h() },
    lines: [],
    stops: [],
    boxes: [],
    emptyLine: {
      x: lineLeft(probe.mFormattedText, probe.position.x(), 0),
      top,
      caretTop,
      caretBottom,
      height: lineHeight(probe.mFormattedText),
      spaceW,
    },
  };
  if (!sourceMap.editable) return g;
  for (const unit of sourceMap.texts) {
    addUnit(g, rc, unit, placedTextAt(measured.blocks, unit.path));
  }
  return finalizeTextGeometry(g);
}

// ── Queries ─────────────────────────────────────────────────────────────────

function newlinesBetween(src: string, a: number, b: number): number {
  let n = 0;
  for (let i = a; i < b; i++) if (src[i] === "\n") n++;
  return n;
}

function stopBox(g: TextGeometry, s: CaretStop): CaretBox {
  const l = g.lines[s.line];
  return { x: s.x, top: l.caretTop, bottom: l.caretBottom };
}

/** Where the caret for a source offset is drawn. */
export function caretAt(g: TextGeometry, offset: number): CaretBox {
  const { stops } = g;
  if (!stops.length) {
    const e = g.emptyLine;
    const before = g.source.slice(0, offset);
    const extra = newlinesBetween(g.source, 0, offset) * e.height;
    const spaces = before.length - before.lastIndexOf("\n") - 1;
    return {
      x: e.x + spaces * e.spaceW,
      top: e.caretTop + extra,
      bottom: e.caretBottom + extra,
    };
  }
  // Exact stop: the LAST one (a wrapped trailing space ends one line and
  // starts the next; the caret belongs at the next line's start).
  let lo = 0;
  let hi = stops.length - 1;
  let prev = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (stops[mid].src <= offset) {
      prev = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (prev >= 0 && stops[prev].src === offset) return stopBox(g, stops[prev]);
  const next = prev + 1 < stops.length ? prev + 1 : -1;
  const pSrc = prev >= 0 ? stops[prev].src : 0;
  const nPrev = newlinesBetween(g.source, pSrc, offset);
  if (
    next >= 0 &&
    (prev < 0 ||
      (nPrev > 0 && newlinesBetween(g.source, offset, stops[next].src) === 0))
  ) {
    return stopBox(g, stops[next]);
  }
  if (prev < 0) return stopBox(g, stops[0]);
  if (nPrev > 0) {
    // A typed newline with nothing drawn after it yet: a virtual line below.
    const l = g.lines[stops[prev].line];
    const h = l.bottom - l.top || g.emptyLine.height;
    const dy = l.bottom - l.top + (nPrev - 1) * h;
    const x = g.emptyLine.x;
    const tail = g.source.slice(
      g.source.lastIndexOf("\n", offset - 1) + 1,
      offset,
    );
    const spaces = /^[ \t]*$/.test(tail) ? tail.length : 0;
    return {
      x: x + spaces * g.emptyLine.spaceW,
      top: l.caretTop + dy,
      bottom: l.caretBottom + dy,
    };
  }
  // Typed spaces with no glyph yet: step the caret right by a space each,
  // never past the next glyph on the same line.
  const box = stopBox(g, stops[prev]);
  // (Emphasis delimiters between draw nothing: `**bold** |` counts one.)
  const gap = g.source.slice(pSrc, offset).replace(/[*_~`]/g, "");
  if (/^[ \t]+$/.test(gap)) {
    const line = g.lines[stops[prev].line];
    const onLine = next >= 0 && stops[next].line === stops[prev].line;
    const room = onLine ? Math.max(0, stops[next].x - box.x) : Infinity;
    box.x += Math.min(gap.length * line.spaceW, room);
  }
  return box;
}

/** The source offset nearest a point (page DU). */
export function offsetAt(g: TextGeometry, x: number, y: number): number {
  if (!g.stops.length) return g.source.length;
  let best = -1;
  let bestD = Infinity;
  g.lines.forEach((l, i) => {
    const d = y < l.top ? l.top - y : y > l.bottom ? y - l.bottom : 0;
    if (d < bestD && g.stops.some((s) => s.line === i)) {
      bestD = d;
      best = i;
    }
  });
  let pick: CaretStop | undefined;
  let pickD = Infinity;
  for (const s of g.stops) {
    if (s.line !== best) continue;
    const d = Math.abs(s.x - x);
    if (
      d < pickD - 0.01 ||
      (Math.abs(d - pickD) <= 0.01 && pick && s.src < pick.src)
    ) {
      pick = s;
      pickD = d;
    }
  }
  return pick?.src ?? 0;
}

/** Highlight rectangles for a selection, one per visual line. */
export function selectionRects(
  g: TextGeometry,
  from: number,
  to: number,
): DuRect[] {
  if (from > to) [from, to] = [to, from];
  const byLine = new Map<number, { x0: number; x1: number }>();
  for (const b of g.boxes) {
    if (b.to <= from || b.from >= to) continue;
    const cur = byLine.get(b.line);
    if (cur) {
      cur.x0 = Math.min(cur.x0, b.x0);
      cur.x1 = Math.max(cur.x1, b.x1);
    } else byLine.set(b.line, { x0: b.x0, x1: b.x1 });
  }
  return [...byLine.entries()].map(([li, r]) => {
    const l = g.lines[li];
    return {
      x: r.x0,
      y: l.caretTop,
      w: r.x1 - r.x0,
      h: l.caretBottom - l.caretTop,
    };
  });
}

export function isStop(g: TextGeometry, offset: number): boolean {
  return g.stops.some((s) => s.src === offset);
}

function posKey(s: CaretStop): string {
  return `${s.line}:${s.x.toFixed(2)}`;
}

/** One visual step left/right (logical order), landing on the lowest source
 *  offset of the target position so typing inherits the preceding style. */
export function stepOffset(
  g: TextGeometry,
  offset: number,
  dir: -1 | 1,
): number {
  const { stops } = g;
  if (!stops.length) return offset;
  const here = caretAt(g, offset);
  const hereKey = stops.find((s) => s.src === offset);
  const sameSpot = (s: CaretStop) =>
    hereKey ? posKey(s) === posKey(hereKey) : Math.abs(s.x - here.x) < 0.01;
  if (dir > 0) {
    const nxt = stops.find((s) => s.src > offset && !sameSpot(s));
    if (!nxt) {
      // Past the last glyph: typed trailing newlines are still reachable.
      return newlinesBetween(g.source, offset, g.source.length) > 0
        ? g.source.length
        : offset;
    }
    return lowestAt(g, nxt);
  }
  for (let i = stops.length - 1; i >= 0; i--) {
    const s = stops[i];
    if (s.src < offset && !sameSpot(s)) return lowestAt(g, s);
  }
  return offset;
}

function lowestAt(g: TextGeometry, target: CaretStop): number {
  const key = posKey(target);
  let lowest = target.src;
  for (const s of g.stops) {
    if (posKey(s) === key && s.src < lowest) lowest = s.src;
  }
  return lowest;
}

function lineOf(g: TextGeometry, offset: number): number {
  const c = caretAt(g, offset);
  let best = 0;
  let bestD = Infinity;
  g.lines.forEach((l, i) => {
    const d = Math.abs(
      (l.caretTop + l.caretBottom) / 2 - (c.top + c.bottom) / 2,
    );
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Up/down one visual line, keeping `goalX`. */
export function verticalOffset(
  g: TextGeometry,
  offset: number,
  dir: -1 | 1,
  goalX: number,
): number {
  if (!g.lines.length) return offset;
  const order = g.lines
    .map((l, i) => ({ i, mid: (l.caretTop + l.caretBottom) / 2 }))
    .sort((a, b) => a.mid - b.mid);
  const cur = order.findIndex((o) => o.i === lineOf(g, offset));
  const target = order[cur + dir];
  if (!target) {
    return dir < 0 ? (g.stops[0]?.src ?? 0) : g.source.length;
  }
  const l = g.lines[target.i];
  return offsetAt(g, goalX, (l.top + l.bottom) / 2);
}

/** Start or end of the caret's visual line. */
export function lineEdgeOffset(
  g: TextGeometry,
  offset: number,
  end: boolean,
): number {
  const li = lineOf(g, offset);
  const on = g.stops.filter((s) => s.line === li);
  if (!on.length) return offset;
  const pick = on.reduce((a, b) =>
    end
      ? (b.x > a.x || (b.x === a.x && b.src > a.src) ? b : a)
      : (b.x < a.x || (b.x === a.x && b.src < a.src) ? b : a)
  );
  return end ? pick.src : lowestAt(g, pick);
}
