// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownCharStyle } from "../source_map.ts";
import {
  lineIndexAt,
  lineTextEnd,
  lineTextStart,
  type MarkedSource,
  type MarkedText,
  writtenStart,
} from "./marked_source.ts";

// What a text draws, as two sources are compared by: `marked` is the quotes and
// items that hold it and the heading it is, outermost first.
export type DrawnText = {
  marked: { key: string; kind: string }[];
  ink: string;
};

// A place on a line of a drawn text: after so many chars that are not spaces and
// so many spaces after them. Where a marker stands there, `side` says whether it
// is before the char after the marker or after the one before it.
export type DrawnPlace = {
  text: number;
  line: number;
  inked: number;
  spaces: number;
  side: "before" | "after";
};

export function isSpace(char: string): boolean {
  return /\s/.test(char);
}

export function readDrawnTexts(texts: MarkedText[]): DrawnText[] {
  return texts.map(({ marked, chars }) => ({ marked, ink: readInk(chars) }));
}

// What chars draw: each that is not a space, with its style; one space for any
// run of them between two on a line; and the breaks but for those at the end. A
// space's own style draws nothing, nor does a space at a line's edge.
export function readInk(
  chars: { char: string; style: MarkdownCharStyle }[],
): string {
  let ink = "";
  let lastStyle: MarkdownCharStyle | undefined;
  let lastWritten = "";
  let isSpaced = false;
  for (const { char, style } of chars) {
    if (char === "\n") {
      ink += "\n";
      isSpaced = false;
    } else if (isSpace(char)) {
      isSpaced = true;
    } else {
      if (isSpaced && ink !== "" && !ink.endsWith("\n")) {
        ink += " ";
      }
      isSpaced = false;
      if (style !== lastStyle) {
        lastStyle = style;
        const { bold, italic, code, link } = style;
        const written = `\0${JSON.stringify([bold, italic, code, link?.url])}`;
        ink += written === lastWritten ? "" : written;
        lastWritten = written;
      }
      ink += STRAIGHT_QUOTES.get(char) ?? char;
    }
  }
  return ink.trimEnd();
}

export function drawsTheSame(a: DrawnText[], b: DrawnText[]): boolean {
  return holdsTheSame(a, b) && a.every(({ ink }, i) => ink === b[i].ink);
}

// Whether there are as many texts, each held by quotes, items and headings of
// the same kinds, of which it shares as many with the text before it.
export function holdsTheSame(a: DrawnText[], b: DrawnText[]): boolean {
  return a.length === b.length &&
    a.every(({ marked }, i) =>
      marked.length === b[i].marked.length &&
      marked.every(({ kind }, depth) => kind === b[i].marked[depth].kind) &&
      countShared(marked, a[i - 1]?.marked) ===
        countShared(b[i].marked, b[i - 1]?.marked)
    );
}

// The place after `chars` in a text.
export function toDrawnPlace(
  text: number,
  chars: { char: string }[],
): DrawnPlace {
  const lines = chars.map(({ char }) => char).join("").split("\n");
  const line = [...lines.at(-1)!];
  return {
    text,
    line: lines.length - 1,
    inked: line.filter((char) => !isSpace(char)).length,
    spaces: line.length - 1 - line.findLastIndex((char) => !isSpace(char)),
    side: "after",
  };
}

export function findDrawnPlace(
  marks: MarkedSource,
  { text: index, line, inked, spaces, side }: DrawnPlace,
): number {
  const { source, lines, texts } = marks;
  const text = texts[index];
  const { chars } = text;
  const breaks = chars.flatMap(({ char }, i) => char === "\n" ? [i] : []);
  // A break that ends a text can be in its source alone.
  const start = line === 0 ? 0 : (breaks[line - 1] ?? chars.length - 1) + 1;
  const end = breaks[line] ?? chars.length;
  let at = start;
  for (let left = inked; left > 0; at++) {
    left -= isSpace(chars[at].char) ? 0 : 1;
  }
  const inkEnd = at;
  while (at < end && at - inkEnd < spaces && isSpace(chars[at].char)) {
    at++;
  }
  if (side === "before" && at < end) {
    return chars[at].from;
  }
  const before = chars[at - 1];
  // A `<br>` starts a line of the text on a line of the source.
  const isLineStart = at === start &&
    (before === undefined || source[before.to - 1] !== ">");
  const place = isLineStart
    ? lineTextStart(
      marks,
      text,
      before ? lineIndexAt(lines, before.to) : text.firstLine,
    )
    : before.to;
  const trimmed = spaces - (at - inkEnd);
  if (trimmed === 0) {
    return place;
  }
  // Spaces that end a line are in its source and not among its chars.
  const lineEnd = end < chars.length
    ? writtenStart(source, chars, end)
    : lineTextEnd(marks, text, lineIndexAt(lines, place));
  const edge = /[ \t]*$/.exec(source.slice(place, lineEnd))![0];
  return lineEnd - edge.length + Math.min(trimmed, edge.length);
}

const STRAIGHT_QUOTES = new Map([
  ["\u2018", "'"],
  ["\u2019", "'"],
  ["\u201c", '"'],
  ["\u201d", '"'],
]);

function countShared(
  marked: DrawnText["marked"],
  before: DrawnText["marked"] = [],
): number {
  const own = marked.findIndex(({ key }, i) => key !== before[i]?.key);
  return own === -1 ? marked.length : own;
}
