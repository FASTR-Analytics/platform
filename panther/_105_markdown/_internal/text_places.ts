// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownSelection } from "../types.ts";
import {
  lineIndexAt,
  lineTextEnd,
  lineTextStart,
  type MarkedSource,
} from "./marked_source.ts";
import { PLAIN_STYLE, type StyledChar } from "./written_chars.ts";

// A place in a text: before the char at `char`, at `offset` in the source, which
// is in what the text writes and never in a marker before it.
export type TextPlace = { text: number; char: number; offset: number };

export type TextRange = { start: TextPlace; end: TextPlace };

export type SourceRange = { from: number; to: number };

// An offset inside what ends a line is at the line's end.
export function readRange(
  { lines }: MarkedSource,
  { anchor, head }: MarkdownSelection,
): SourceRange {
  const [from, to] = [anchor, head].toSorted((a, b) => a - b).map((offset) =>
    Math.min(offset, lines[lineIndexAt(lines, offset)].to)
  );
  return { from, to };
}

// `undefined` on a line that no text is on.
export function findTextPlace(
  marks: MarkedSource,
  offset: number,
): TextPlace | undefined {
  const { lines, texts } = marks;
  const line = lineIndexAt(lines, offset);
  const index = texts.findIndex(({ firstLine, lastLine }) =>
    firstLine <= line && line <= lastLine
  );
  if (index === -1) {
    return undefined;
  }
  const text = texts[index];
  const after = text.chars.findIndex(({ from }) => from >= offset);
  return {
    text: index,
    char: after === -1 ? text.chars.length : after,
    offset: line > lineIndexAt(lines, text.to)
      ? text.to
      : Math.max(offset, lineTextStart(marks, text, line)),
  };
}

export function toStartPlace(marks: MarkedSource, index: number): TextPlace {
  const text = marks.texts[index];
  const offset = lineTextStart(marks, text, text.firstLine);
  return { text: index, char: 0, offset };
}

export function toEndPlace({ texts }: MarkedSource, index: number): TextPlace {
  const { chars, to } = texts[index];
  return { text: index, char: chars.length, offset: to };
}

// The part of the texts between two offsets. On a line that no text is on, it
// starts with the next text and ends with the one before. `undefined` where that
// leaves no text between them.
export function readTextRange(
  marks: MarkedSource,
  { from, to }: SourceRange,
): TextRange | undefined {
  const { lines, texts } = marks;
  const next = texts.findIndex(({ firstLine }) =>
    lines[firstLine].from >= from
  );
  const previous = texts.findLastIndex(({ lastLine }) =>
    lines[lastLine].to <= to
  );
  const start = findTextPlace(marks, from) ??
    (next === -1 ? undefined : toStartPlace(marks, next));
  const end = findTextPlace(marks, to) ??
    (previous === -1 ? undefined : toEndPlace(marks, previous));
  const isBefore = start && end &&
    (start.text < end.text ||
      start.text === end.text && start.char <= end.char);
  return isBefore ? { start, end } : undefined;
}

// How many spaces of the source before a place end its line, where they draw
// nothing until a char follows them.
export function countTrimmedSpaces(
  marks: MarkedSource,
  { text: index, char, offset }: TextPlace,
): number {
  const { source, lines, texts } = marks;
  const text = texts[index];
  const line = lineIndexAt(lines, offset);
  const next = text.chars[char];
  if (next !== undefined && next.char !== "\n") {
    return 0;
  }
  const start = Math.max(
    text.chars[char - 1]?.to ?? text.from,
    lines[line].from,
  );
  const end = next?.from ?? lineTextEnd(marks, text, line);
  return /^[ \t]*$/.test(source.slice(offset, end))
    ? /[ \t]*$/.exec(source.slice(start, offset))![0].length
    : 0;
}

// The style typed text takes between two chars of a line: that of the one
// before it, or the bold and italic of the one after it at the line's start. Code
// and a link there do not hold it, as they hold nothing typed before them inside a
// line.
export function readJoinedStyle(
  before: StyledChar | undefined,
  after: StyledChar | undefined,
): Pick<StyledChar, "style" | "link"> {
  if (before && before.char !== "\n") {
    return { style: before.style, link: before.link };
  }
  if (after && after.char !== "\n") {
    const { bold, italic } = after.style;
    return { style: { bold, italic, code: false } };
  }
  return { style: PLAIN_STYLE };
}
