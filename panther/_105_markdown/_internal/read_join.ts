// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownTypingStyle } from "../types.ts";
import {
  headingMarkerOf,
  lineIndexAt,
  lineTextStart,
  type MarkedSource,
  type MarkedText,
  readLineBreak,
  underlineOf,
} from "./marked_source.ts";
import { leaveBlocks, type LeftTexts } from "./move_blocks.ts";
import {
  countTrimmedSpaces,
  readJoinedStyle,
  type TextRange,
} from "./text_places.ts";
import { toTypedChars } from "./write_chars.ts";
import {
  isBlank,
  isLineEnd,
  PLAIN_STYLE,
  readWrittenChars,
  splitLines,
  toDrawnString,
  type WrittenChar,
} from "./written_chars.ts";

// The part of the texts that an edit replaces.
export type Replaced = {
  marks: MarkedSource;
  range: TextRange;
  first: MarkedText;
  last: MarkedText;
  firstChars: WrittenChar[];
  // What writes a break in the first text.
  lineBreak: string;
  left: LeftTexts;
};

// The chars on each side of what is replaced, and what goes between them.
export type Join = {
  kept: WrittenChar[];
  // Spaces of the source that draw nothing until a char stands next to them.
  spacesBefore: WrittenChar[];
  typed: WrittenChar[];
  spacesAfter: WrittenChar[];
  rest: WrittenChar[];
  // What `kept` and `rest` have on the line of the join.
  headLine: WrittenChar[];
  tailLine: WrittenChar[];
  // Where `kept` ends in the source, where `typed` goes, and where `rest`
  // starts.
  from: number;
  at: number;
  to: number;
};

export function readReplaced(marks: MarkedSource, range: TextRange): Replaced {
  const first = marks.texts[range.start.text];
  return {
    marks,
    range,
    first,
    last: marks.texts[range.end.text],
    firstChars: readWrittenChars(marks, first),
    lineBreak: readLineBreak(marks, first),
    left: leaveBlocks(marks, range),
  };
}

export function readJoin(
  replaced: Replaced,
  typed: string,
  typingStyle: MarkdownTypingStyle,
): Join {
  const { marks, range: { start, end }, first, last, firstChars, lineBreak } =
    replaced;
  const { source, lines } = marks;
  const lastChars = first === last
    ? firstChars
    : readWrittenChars(marks, last).map((char) =>
      isLineEnd(char) ? { ...char, source: lineBreak } : char
    );
  const kept = firstChars.slice(0, start.char);
  const rest = lastChars.slice(end.char);
  const headLine = kept.slice(kept.findLastIndex(isLineEnd) + 1);
  const [{ chars: tailLine }] = splitLines(rest);
  const line = lineIndexAt(lines, start.offset);
  const from = headLine.at(-1)?.place?.to ?? lineTextStart(marks, first, line);
  const isEndTrimmed = /^[ \t]*$/.test(source.slice(last.to, end.offset));
  const to = rest[0]?.place?.from ??
    (isEndTrimmed ? Math.max(last.to, end.offset) : last.to);
  const trimmed = headLine.length > 0 ? countTrimmedSpaces(marks, start) : 0;
  const isAtLineStart = end.char === 0 || isLineEnd(lastChars[end.char - 1]);
  const indent = tailLine.length > 0 && isAtLineStart
    ? /^[ \t]*/.exec(source.slice(end.offset, to))![0]
    : "";
  const { style, link } = readJoinedStyle(headLine.at(-1), tailLine[0]);
  const typedStyle = style.code ? style : {
    ...style,
    bold: typingStyle.bold ?? style.bold,
    italic: typingStyle.italic ?? style.italic,
  };
  return dropLoneBreaks(replaced, {
    kept,
    spacesBefore: toSpaces(source.slice(start.offset - trimmed, start.offset)),
    typed: toTypedChars(typed, { style: typedStyle, link }, {
      lineBreak,
      before: toDrawnString(headLine),
      after: toDrawnString(tailLine),
      isMarkerPlace: isMarkerPlace(first, kept),
    }),
    spacesAfter: toSpaces(indent),
    rest,
    headLine,
    tailLine,
    from,
    at: Math.min(Math.max(start.offset, from), Math.max(from, to)),
    to,
  });
}

export function toJoinedChars(join: Join): WrittenChar[] {
  const { kept, spacesBefore, typed, spacesAfter, rest } = join;
  return [...kept, ...spacesBefore, ...typed, ...spacesAfter, ...rest];
}

// Whether a heading has `#`s before its text, whose line holds the text whole.
export function hasHashes(text: MarkedText): boolean {
  return headingMarkerOf(text.marked) !== undefined &&
    underlineOf(text) === undefined;
}

// No marker can stand on the line of a heading's text after its `#`s.
export function isMarkerPlace(
  text: MarkedText,
  before: WrittenChar[],
): boolean {
  return !hasHashes(text) || before.some(isLineEnd);
}

// A text of breaks alone draws nothing, and a tag that starts one is HTML.
function dropLoneBreaks({ range, first, last }: Replaced, join: Join): Join {
  const isLone = join.typed.length === 0 &&
    toJoinedChars(join).every((char) => char.char === "\n" || isBlank([char]));
  return isLone
    ? {
      ...join,
      kept: [],
      rest: [],
      headLine: [],
      tailLine: [],
      from: first.from,
      to: Math.max(last.to, range.end.offset),
    }
    : join;
}

function toSpaces(spaces: string): WrittenChar[] {
  return [...spaces].map((char) => ({
    char,
    style: PLAIN_STYLE,
    source: char,
  }));
}
