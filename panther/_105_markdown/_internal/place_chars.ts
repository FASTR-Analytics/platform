// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RenderContext, TextInfoUnkeyed } from "../deps.ts";
import type { MarkdownTextChar, MarkdownTextUnit } from "../source_map.ts";
import type { TextGeometryLine } from "../text_geometry.ts";
import { isSpace } from "./drawn_texts.ts";

// A line as its text draws it, from its left edge once aligned.
export type DrawnLine = Omit<TextGeometryLine, "caretStops" | "charBoxes"> & {
  x: number;
  runs: DrawnRun[];
};

// What a text writes, and the source of each char of it.
export type SourceText = Pick<MarkdownTextUnit, "from"> & {
  chars: SourceChar[];
};

export type SourceChar = Pick<MarkdownTextChar, "char" | "from" | "to">;

// The lines of a text with the place of each char they draw. An offset that ends
// a line and starts the next has its stop on the next alone, so that each offset
// has one place, and a line's edge is a place on that line.
export function placeChars(
  rc: RenderContext,
  lines: DrawnLine[],
  { chars, from }: SourceText,
): TextGeometryLine[] {
  let at = 0;
  const placed = lines.map(({ x, runs, ...line }, i): TextGeometryLine => {
    if (runs.length === 0) {
      at = i === 0 ? 0 : endOfBreak(chars, at);
      const offset = chars[at]?.from ?? chars.at(-1)?.to ?? from;
      return { ...line, caretStops: [{ offset, x }], charBoxes: [] };
    }
    const charBoxes: TextGeometryLine["charBoxes"] = [];
    const xOfStop = new Map<number, number>();
    for (const run of runs) {
      const clusters = splitClusters(run.text);
      const edges = measureEdges(rc, run, clusters, line.spaceWidth);
      clusters.forEach((cluster, k) => {
        const { start, end } = findDrawnCluster(chars, at, cluster);
        at = end;
        if (start === end) {
          return;
        }
        const { from } = chars[start];
        const { to } = chars[end - 1];
        const [x0, x1] = [edges[k], edges[k + 1]];
        charBoxes.push({ from, to, x0, x1 });
        // Chars drawn from one piece of source, as an entity's are, have a stop
        // before the first and after the last alone.
        if (chars[start - 1]?.from !== from) {
          xOfStop.set(from, x0);
        }
        if (chars[end]?.to !== to) {
          xOfStop.set(to, x1);
        }
      });
    }
    return {
      ...line,
      caretStops: [...xOfStop].map(([offset, x]) => ({ offset, x })),
      charBoxes,
    };
  });
  return placed.map((line, i) => ({
    ...line,
    caretStops: line.caretStops.filter(({ offset }) =>
      offset !== placed[i + 1]?.caretStops.at(0)?.offset
    ),
  }));
}

type DrawnRun = { text: string; x: number; width: number; ti: TextInfoUnkeyed };

// From one place among a text's chars to another, the same where it holds none.
type CharRange = { start: number; end: number };

const CLUSTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// What a reader takes for one char each: a letter with its accents, an emoji
// joined of several.
function splitClusters(text: string): string[] {
  return Array.from(CLUSTERS.segment(text), ({ segment }) => segment);
}

function endOfBreak(chars: SourceChar[], at: number): number {
  return chars.findIndex(({ char }, i) => i >= at && char === "\n") + 1;
}

// From the first char a cluster draws to the last, each looked for past the one
// before it.
function findDrawnCluster(
  chars: SourceChar[],
  at: number,
  cluster: string,
): CharRange {
  return [...cluster].reduce<CharRange>((found, drawn) => {
    const next = findDrawnChars(chars, found.end, drawn);
    if (next.start === next.end) {
      return found;
    }
    return found.start === found.end ? next : { ...next, start: found.start };
  }, { start: at, end: at });
}

// The chars that a drawn one stands for: a space, for all of the spaces it is
// drawn for, and any other, for itself, past what no line draws, which is a
// break and the spaces at a line's edge. None for a char the text does not
// write, as the one that keeps an empty page text's line.
function findDrawnChars(
  chars: SourceChar[],
  at: number,
  drawn: string,
): CharRange {
  if (drawn === " ") {
    let end = at;
    while (
      end < chars.length && chars[end].char !== "\n" && isSpace(chars[end].char)
    ) {
      end++;
    }
    return { start: at, end };
  }
  let start = at;
  while (
    start < chars.length && chars[start].char !== drawn &&
    isSpace(chars[start].char)
  ) {
    start++;
  }
  return chars[start]?.char === drawn
    ? { start, end: start + 1 }
    : { start: at, end: at };
}

// The left edge of each cluster of a run, and the right edge of its last. A
// measured text is trimmed at its end, so the width of a space there is added.
function measureEdges(
  rc: RenderContext,
  { x, width, ti }: DrawnRun,
  clusters: string[],
  spaceWidth: number,
): number[] {
  const lefts = clusters.map((_, k) => {
    const before = clusters.slice(0, k).join("");
    const trimmed = before.trimEnd();
    return x + rc.mText(trimmed, ti, Infinity).dims.w() +
      (before.length - trimmed.length) * spaceWidth;
  });
  return [...lefts, x + width];
}
