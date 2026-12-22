// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  firstLineBaseline,
  formattedLineHeight,
} from "./_internal/formatted_text.ts";
import { measureMarkdown } from "./_internal/measure_markdown.ts";
import {
  type DrawnLine,
  placeChars,
  type SourceChar,
} from "./_internal/place_chars.ts";
import {
  type Affine,
  affineRect,
  applyAffine,
  CustomMarkdownStyle,
  getAlignedX,
  type Hittable,
  type MarkdownBlockText,
  type PageTextPrimitive,
  RectCoordsDims,
  type RenderContext,
  type TextInfoUnkeyed,
  walkPrimitives,
} from "./deps.ts";
import { mapMarkdownSource } from "./source_map.ts";
import type { MeasuredMarkdown } from "./types.ts";

// Where a text that is drawn has each place of its source, in the DU of the
// scene that is shown.
export type TextGeometry = {
  source: string;
  // The rect the text may fill.
  bounds: RectCoordsDims;
  // Where a line with no char on it starts.
  emptyLineX: number;
  // Those drawn, top to bottom. None where no edit addresses the text.
  lines: TextGeometryLine[];
};

export type TextGeometryLine = {
  // A caret on the line is from `top` to `caretBottom`; the line is hit down to
  // `bottom`.
  top: number;
  caretBottom: number;
  bottom: number;
  spaceWidth: number;
  // That of the text it is a line of, whatever its runs are drawn in.
  color: string;
  // The offsets a caret stands at on the line, in source order. None where the
  // text draws no char.
  caretStops: { offset: number; x: number }[];
  // The chars it draws and the source of each, a run of spaces being one, and a
  // letter with its accents, and a joined emoji.
  charBoxes: { from: number; to: number; x0: number; x1: number }[];
};

// `color` is that of the text it stands in.
export type CaretBox = {
  x: number;
  top: number;
  bottom: number;
  color: string;
};

// The geometry of a markdown whose scene `affine` places.
export function measureMarkdownTextGeometry(
  rc: RenderContext,
  mMarkdown: MeasuredMarkdown,
  affine: Affine,
): TextGeometry {
  const { inputs, scene } = mMarkdown;
  const frame = new RectCoordsDims(scene.frame);
  const { alignH } = new CustomMarkdownStyle(inputs.style)
    .getMergedMarkdownStyle();
  const emptyLineX = getAlignedX(frame.x(), frame.w(), alignH);
  return {
    source: inputs.markdown,
    bounds: affineRect(affine, frame),
    emptyLineX: applyAffine(affine, { x: emptyLineX, y: 0 }).x,
    lines: measureMarkdownLines(rc, mMarkdown).map((line) =>
      placeLine(affine, line)
    ),
  };
}

// The geometry of a page text, which draws `source` with each run of its spaces
// as one.
export function measurePlainTextGeometry(
  rc: RenderContext,
  { mText, position, alignH, hitBounds }:
    & PageTextPrimitive
    & Hittable<"label">,
  source: string,
): TextGeometry {
  const { ti } = mText;
  const space = measureSpace(rc, ti);
  const lines = mText.lines.map(({ text, w, y }): DrawnLine => {
    const x = getAlignedX(position.x(), -w, alignH);
    const baseline = hitBounds.y() + y;
    const bottom = baseline + space.descent;
    return {
      x,
      top: baseline - space.ascent,
      caretBottom: bottom,
      bottom,
      spaceWidth: space.width,
      color: ti.color,
      runs: [{ text, x, width: w, ti }],
    };
  });
  const chars = Array.from(
    source.matchAll(/./gsu),
    ({ 0: char, index }): SourceChar => ({
      char,
      from: index,
      to: index + char.length,
    }),
  );
  return {
    source,
    bounds: hitBounds,
    emptyLineX: position.x(),
    lines: placeChars(rc, lines, { chars, from: 0 }),
  };
}

// The caret of an offset. What is typed where no text draws it yet, a line break
// or a space, moves it on by a line or by a space, so that typing it shows.
// Undefined where no edit addresses the text.
export function caretAt(
  geometry: TextGeometry,
  offset: number,
): CaretBox | undefined {
  return findCaret(geometry, offset)?.box;
}

export function offsetAt(
  { source, lines }: TextGeometry,
  x: number,
  y: number,
): number {
  const line = findNearest(
    lines.filter(hasCaretStops),
    ({ top, bottom }) => Math.max(top - y, y - bottom, 0),
  );
  const stop = findNearest(
    line?.caretStops ?? [],
    (stop) => Math.abs(stop.x - x),
  );
  return stop?.offset ?? source.length;
}

// One rect for each line that draws any of the source between two offsets, in
// either order.
export function selectionRects(
  { lines }: TextGeometry,
  anchor: number,
  head: number,
): RectCoordsDims[] {
  const from = Math.min(anchor, head);
  const to = Math.max(anchor, head);
  return lines.flatMap(({ top, caretBottom, charBoxes }) => {
    const selected = charBoxes.filter((box) => box.from < to && box.to > from);
    const first = selected.at(0);
    const last = selected.at(-1);
    return first && last
      ? new RectCoordsDims({
        x: first.x0,
        y: top,
        w: last.x1 - first.x0,
        h: caretBottom - top,
      })
      : [];
  });
}

// The next stop in a direction that is at another place. Of the offsets at one
// place it is the lowest, so that what is typed there takes the style of the
// char before it.
export function stepOffset(
  geometry: TextGeometry,
  offset: number,
  direction: -1 | 1,
): number {
  const { source, lines } = geometry;
  const here = caretAt(geometry, offset);
  const places = lines.flatMap((line) =>
    line.caretStops.map((stop) => ({
      offset: stop.offset,
      box: toBox(line, stop),
    }))
  );
  const isElsewhere = ({ box }: { box: CaretBox }) =>
    here !== undefined && !isSamePlace(box, here);
  const next = direction === 1
    ? places.find((place) => place.offset > offset && isElsewhere(place))
    : places.findLast((place) => place.offset < offset && isElsewhere(place));
  if (next) {
    return places.find(({ box }) => isSamePlace(box, next.box))!.offset;
  }
  // The line breaks typed after the last char are still to be reached.
  return direction === 1 && countBreaks(source.slice(offset)) > 0
    ? source.length
    : offset;
}

// The offset nearest `goalX` on the drawn line above or below, and past the
// first or the last, the text's edge.
export function verticalOffset(
  geometry: TextGeometry,
  offset: number,
  direction: -1 | 1,
  goalX: number,
): number {
  const { source, lines } = geometry;
  const caret = findCaret(geometry, offset);
  if (caret === undefined) {
    return offset;
  }
  const below = caret.line + 1;
  const next = direction === 1
    ? lines.slice(below).find(hasCaretStops)
    : lines.slice(0, caret.isUnder ? below : caret.line)
      .findLast(hasCaretStops);
  if (next) {
    return offsetAt(geometry, goalX, (next.top + next.bottom) / 2);
  }
  return direction === 1
    ? source.length
    : lines.find(hasCaretStops)?.caretStops[0].offset ?? 0;
}

// An edge of the drawn line a caret is on, and the caret's own offset on a line
// that draws nothing.
export function lineEdgeOffset(
  geometry: TextGeometry,
  offset: number,
  edge: "start" | "end",
): number {
  const caret = findCaret(geometry, offset);
  if (caret === undefined || caret.isUnder) {
    return offset;
  }
  const { caretStops } = geometry.lines[caret.line];
  return caretStops.at(edge === "start" ? 0 : -1)?.offset ?? offset;
}

type Caret = {
  box: CaretBox;
  // The index of the drawn line it is on, or, with `isUnder`, of the last one
  // before the line break it is after.
  line: number;
  isUnder: boolean;
};

// Two places nearer than this are one, since those of two runs are measured
// apart and differ in their last digits.
const SAME_PLACE_DU = 0.01;

// A map with no text is of a markdown that draws no char and has no empty item,
// quote or heading, whose caret stands on the line a letter would make.
function measureMarkdownLines(
  rc: RenderContext,
  { inputs, scene, autofitScale }: MeasuredMarkdown,
): TextGeometryLine[] {
  const { editable, texts } = mapMarkdownSource(inputs.markdown);
  if (!editable) {
    return [];
  }
  if (texts.length === 0) {
    const { blocks: [letter] } = measureMarkdown(
      rc,
      scene.frame.w,
      { ...inputs, markdown: "x" },
      autofitScale ?? 1,
    );
    return placeChars(rc, toDrawnLines(rc, letter.texts[0]), {
      chars: [],
      from: 0,
    });
  }
  const drawn = walkPrimitives(scene).flatMap(({ primitive }) =>
    primitive.type === "markdown-block" ? primitive.texts : []
  );
  if (drawn.length !== texts.length) {
    throw new Error(
      `A markdown draws ${drawn.length} texts and its source writes ${texts.length}: ${
        JSON.stringify(inputs.markdown)
      }`,
    );
  }
  return texts.flatMap((text, i) =>
    placeChars(rc, toDrawnLines(rc, drawn[i]), text)
  );
}

// A line with no run is as deep as one that holds a space.
function toDrawnLines(
  rc: RenderContext,
  { ti, lines }: MarkdownBlockText,
): DrawnLine[] {
  const space = measureSpace(rc, ti);
  return lines.map(({ x, top, baseline, runs }) => ({
    x,
    top,
    caretBottom: baseline +
      (runs.length === 0
        ? space.descent
        : Math.max(...runs.map(({ descent }) => descent))),
    bottom: top + formattedLineHeight(ti),
    spaceWidth: space.width,
    color: ti.color,
    runs,
  }));
}

function measureSpace(
  rc: RenderContext,
  ti: TextInfoUnkeyed,
): { width: number; ascent: number; descent: number } {
  const space = rc.mText(" ", ti, Infinity);
  const ascent = firstLineBaseline(space);
  return { width: space.dims.w(), ascent, descent: space.dims.h() - ascent };
}

function placeLine(
  affine: Affine,
  { top, caretBottom, bottom, spaceWidth, color, caretStops, charBoxes }:
    TextGeometryLine,
): TextGeometryLine {
  const toX = (x: number) => applyAffine(affine, { x, y: 0 }).x;
  const toY = (y: number) => applyAffine(affine, { x: 0, y }).y;
  return {
    top: toY(top),
    caretBottom: toY(caretBottom),
    bottom: toY(bottom),
    spaceWidth: affine.sf * spaceWidth,
    color,
    caretStops: caretStops.map(({ offset, x }) => ({ offset, x: toX(x) })),
    charBoxes: charBoxes.map(({ from, to, x0, x1 }) => ({
      from,
      to,
      x0: toX(x0),
      x1: toX(x1),
    })),
  };
}

function findCaret(
  { source, emptyLineX, lines }: TextGeometry,
  offset: number,
): Caret | undefined {
  if (lines.length === 0) {
    return undefined;
  }
  const stops = lines.flatMap(({ caretStops }, line) =>
    caretStops.map((stop) => ({ ...stop, line }))
  );
  const before = stops.findLast((stop) => stop.offset <= offset);
  const after = stops.find((stop) => stop.offset > offset);
  const { offset: from, x, line } = before ??
    { offset: 0, x: emptyLineX, line: 0 };
  const undrawn = source.slice(from, offset);
  const breaks = countBreaks(undrawn);
  // On the line of source the next char is on, as before its marker.
  const isBeforeNext = after !== undefined &&
    (before === undefined ||
      breaks > 0 && countBreaks(source.slice(offset, after.offset)) === 0);
  if (isBeforeNext) {
    return {
      box: toBox(lines[after.line], after),
      line: after.line,
      isUnder: false,
    };
  }
  const { top, caretBottom, bottom, spaceWidth, color } = lines[line];
  const typedWidth = countTypedSpaces(undrawn) * spaceWidth;
  if (breaks > 0) {
    const down = breaks * (bottom - top);
    return {
      box: {
        x: emptyLineX + typedWidth,
        top: top + down,
        bottom: caretBottom + down,
        color,
      },
      line,
      isUnder: true,
    };
  }
  const room = after?.line === line ? after.x - x : Infinity;
  return {
    box: toBox(lines[line], { x: x + Math.min(typedWidth, room) }),
    line,
    isUnder: false,
  };
}

function hasCaretStops({ caretStops }: TextGeometryLine): boolean {
  return caretStops.length > 0;
}

function toBox(
  { top, caretBottom, color }: TextGeometryLine,
  { x }: { x: number },
): CaretBox {
  return { x, top, bottom: caretBottom, color };
}

function countBreaks(source: string): number {
  return source.split("\n").length - 1;
}

// The spaces that end source no text draws, past the markers of an emphasis or a
// code span, where nothing else is after its last line break.
function countTypedSpaces(undrawn: string): number {
  const typed = undrawn.slice(undrawn.lastIndexOf("\n") + 1)
    .replace(/[*_~`]/g, "");
  return /^[ \t]*$/.test(typed) ? typed.length : 0;
}

function isSamePlace(a: CaretBox, b: CaretBox): boolean {
  return Math.abs(a.x - b.x) < SAME_PLACE_DU &&
    Math.abs(a.top - b.top) < SAME_PLACE_DU;
}

// The first of those as near as any.
function findNearest<T>(
  items: T[],
  distanceOf: (item: T) => number,
): T | undefined {
  return items.reduce<T | undefined>(
    (nearest, item) =>
      nearest === undefined ||
        distanceOf(item) < distanceOf(nearest) - SAME_PLACE_DU
        ? item
        : nearest,
    undefined,
  );
}
