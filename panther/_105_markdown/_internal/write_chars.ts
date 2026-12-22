// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isSpace } from "./drawn_texts.ts";
import {
  ASTERISKS,
  codeSpan,
  type EmphasisRun,
  type EmphasisWriting,
  EMPTY_LINK,
  encodeWhitespace,
  escapeMarkdownText,
  LINE_BREAK_TAG,
  linkDestination,
  markersOf,
  nestedEmphasisString,
  separateEmphasisString,
} from "./write_inlines.ts";
import {
  type CharPart,
  isLineEnd,
  isSameEmphasis,
  isStyled,
  splitLines,
  type StyledChar,
  type WrittenChar,
  type WrittenLink,
} from "./written_chars.ts";

// How chars are written anew. `kept`: each as its author wrote it. `needed`:
// with a backslash where markdown could read syntax. `all`: with every
// punctuation escaped and each run in emphasis markers of its own, which nothing
// beside them can undo.
export type WritingWay = {
  escapes: "kept" | "needed" | "all";
  emphasis: EmphasisWriting;
};

export type TypedContext = {
  // What writes a break.
  lineBreak: string;
  // What is drawn on the first line before it, and on the last after it.
  before: string;
  after: string;
  // Whether its first line is one where a marker could stand.
  isMarkerPlace: boolean;
};

// The ways to write a part of a text anew, the nearest to its author's first:
// with underscores where that is how `source` writes the emphasis it has.
export function toWritingWays(
  source: string,
  chars: WrittenChar[],
): WritingWay[] {
  const isUnderscored = !source.includes("*") &&
    chars.some(({ place, style }) => place && (style.bold || style.italic));
  return isUnderscored
    ? [{ escapes: "kept", emphasis: UNDERSCORES }, ...WRITING_WAYS]
    : WRITING_WAYS;
}

// The part of a text that a way writes anew to write `part`: out to where no
// emphasis, code or link is open, so that what it writes closes what it opens.
// With escapes it is whole lines and the one after, which can start as a marker
// does; with all of them it is the text, in which a marker that pairs with none
// can pair with a new one.
export function openPart(
  chars: WrittenChar[],
  { from, to }: CharPart,
  { escapes }: WritingWay,
): CharPart {
  if (escapes === "all") {
    return { from: 0, to: chars.length };
  }
  const ends = chars.flatMap((char, i) => isLineEnd(char) ? [i] : []);
  const isLines = escapes === "needed";
  let start = isLines ? (ends.findLast((i) => i < from) ?? -1) + 1 : from;
  let end = isLines ? ends.filter((i) => i >= to).at(1) ?? chars.length : to;
  while (start > 0 && isStyled(chars[start - 1])) {
    start--;
  }
  while (end < chars.length && isStyled(chars[end])) {
    end++;
  }
  return { from: start, to: end };
}

export function writeChars(
  chars: WrittenChar[],
  way: WritingWay,
  { isLineStart, isMarkerPlace }: {
    isLineStart: boolean;
    isMarkerPlace: boolean;
  },
): string {
  const ends = chars.filter(isLineEnd);
  return splitLines(chars).map(({ chars: line }, i) => {
    const written = i > 0 || isLineStart
      ? writeLine(line, way, i > 0 || isMarkerPlace)
      : writeRuns(line, way);
    return written + (ends[i]?.source ?? "");
  }).join("");
}

// Typed text, written so that it draws as it was typed. A marker typed at a
// line's start is text until a space makes it one, and a space there is an
// entity, which markdown neither trims nor reads as an indent. A pipe is an
// entity and never `\|`, because markdown-it takes any line with a `|` for a
// table's header.
export function toTypedChars(
  text: string,
  { style, link }: Pick<StyledChar, "style" | "link">,
  { lineBreak, before, after, isMarkerPlace }: TypedContext,
): WrittenChar[] {
  const lines = text.split("\n");
  return lines.flatMap((line, i) => {
    const isLast = i === lines.length - 1;
    const head = i === 0 ? before : "";
    const marker = i === 0 && !isMarkerPlace
      ? undefined
      : findMarkerEscape(head + line + (isLast ? after : ""));
    const textStart = line.length - line.trimStart().length;
    let at = 0;
    const chars = [...line].map((char): WrittenChar => {
      const start = at;
      at += char.length;
      const source = style.code
        ? char
        : head.trim() === "" && start < textStart
        ? encodeWhitespace(char)
        : head.length + start === marker
        ? `\\${char}`
        : isSyntax(char, line.slice(at))
        ? escapeChar(char)
        : char;
      return { char, style, link, source };
    });
    const isNextBlank = i + 1 < lines.length - 1 && lines[i + 1] === "";
    const source = isNextBlank ? lineBreak.replace(/[ \t]+$/, "") : lineBreak;
    return isLast ? chars : [...chars, { char: "\n", style, link, source }];
  });
}

export function escapeWholly(chars: WrittenChar[]): WrittenChar[] {
  return chars.map((written) =>
    written.style.code || isSpace(written.char)
      ? written
      : { ...written, source: escapeAnyChar(written.char) }
  );
}

// Where a backslash keeps a line from starting with a marker or an underline.
export function findMarkerEscape(line: string): number | undefined {
  const marker = MARKER_AT_START.exec(line)?.[0];
  return marker === undefined ? undefined : marker.length - 1;
}

// The source of a line's text with that backslash. An asterisk before a char starts
// an emphasis: one that is drawn there has its backslash.
export function escapeMarker(text: string): string {
  const at = findMarkerEscape(text);
  return at === undefined || /^\*\S/.test(text)
    ? text
    : `${text.slice(0, at)}\\${text.slice(at)}`;
}

const UNDERSCORES: EmphasisWriting = { "*": "_", "**": "__" };

// Italic beside bold can need another char than the bold's.
const MIXED: EmphasisWriting = { "*": "_", "**": "**" };

const WRITING_WAYS: WritingWay[] = [
  { escapes: "kept", emphasis: ASTERISKS },
  { escapes: "kept", emphasis: MIXED },
  { escapes: "needed", emphasis: ASTERISKS },
  { escapes: "needed", emphasis: MIXED },
  { escapes: "all", emphasis: ASTERISKS },
];

const MARKER_AT_START = /^\s*(?:[-+*>#=]|\d{1,9}[.)])/;

// markdown-it reads `x \| y` over `---` as a table.
const PIPE_ENTITY = "&#124;";

function isSyntax(char: string, rest: string): boolean {
  return /[\\*_`[\]~|]/.test(char) ||
    (char === "<" && /^[A-Za-z/!?]/.test(rest)) ||
    (char === "&" && /^#?[A-Za-z0-9]+;/.test(rest));
}

function escapeChar(char: string): string {
  return char === "|" ? PIPE_ENTITY : `\\${char}`;
}

function escapeAnyChar(char: string): string {
  return char === "|" ? PIPE_ENTITY : escapeMarkdownText(char);
}

// A line from its start, where a space is an indent and a char can be a marker.
function writeLine(
  chars: WrittenChar[],
  way: WritingWay,
  isMarkerPlace: boolean,
): string {
  if (way.escapes === "kept") {
    return writeRuns(chars, way);
  }
  const start = chars.findIndex(({ char }) => !isSpace(char));
  const spaces = start === -1 ? chars : chars.slice(0, start);
  const indent = spaces.map(({ char }) => encodeWhitespace(char)).join("");
  const runs = writeRuns(chars.slice(spaces.length), way);
  // A tag alone on a line starts HTML.
  const text = runs === LINE_BREAK_TAG ? EMPTY_LINK + runs : runs;
  return indent + (isMarkerPlace ? escapeMarker(text) : text);
}

function writeRuns(chars: WrittenChar[], way: WritingWay): string {
  const runs = groupChars(chars, (a, b) => a.link === b.link)
    .flatMap((group) => {
      const [{ link }] = group;
      const styled = toEmphasisRuns(group, way);
      if (link === undefined) {
        return styled;
      }
      // No link can hold the empty one that parts two runs.
      return way.escapes === "all"
        ? styled.map((run) => ({ ...run, body: writeLink(run.body, link) }))
        : [toLinkRun(group, styled, link, way)];
    });
  return way.escapes === "all"
    ? separateEmphasisString(runs)
    : nestedEmphasisString(runs, way.emphasis);
}

// The emphasis that all of a link's text has goes around the link.
function toLinkRun(
  chars: WrittenChar[],
  runs: EmphasisRun[],
  link: WrittenLink,
  { escapes, emphasis }: WritingWay,
): EmphasisRun {
  const markers = runs[0].markers.filter((marker) =>
    runs.every((run) => run.markers.includes(marker))
  );
  const text = nestedEmphasisString(
    runs.map(({ markers: own, body }) => ({
      markers: own.filter((marker) => !markers.includes(marker)),
      body,
    })),
    emphasis,
  );
  const isWhole = chars.length === link.length && runs.length === 1 &&
    chars.every(({ place }) => place !== undefined);
  const isKept = escapes === "kept" && link.close !== undefined &&
    (link.open === "[" || isWhole);
  return {
    markers,
    body: isKept ? `${link.open}${text}${link.close}` : writeLink(text, link),
  };
}

function writeLink(text: string, { url }: WrittenLink): string {
  return `[${text}](${linkDestination(url)})`;
}

function toEmphasisRuns(chars: WrittenChar[], way: WritingWay): EmphasisRun[] {
  return groupChars(chars, (a, b) => isSameEmphasis(a.style, b.style))
    .map((run) => {
      const [{ style: { bold, italic, code } }] = run;
      const emphasis = bold && italic
        ? "bold-italic"
        : bold
        ? "bold"
        : italic
        ? "italic"
        : undefined;
      const body = code
        ? codeSpan(run.map(({ char }) => char).join(""))
        : run.map((written, i) => writeChar(written, run[i - 1], way)).join("");
      return { markers: markersOf(emphasis), body };
    });
}

function groupChars(
  chars: WrittenChar[],
  isAlike: (a: WrittenChar, b: WrittenChar) => boolean,
): WrittenChar[][] {
  const starts = chars.flatMap((char, i) =>
    i === 0 || !isAlike(char, chars[i - 1]) ? [i] : []
  );
  return starts.map((start, i) => chars.slice(start, starts[i + 1]));
}

function writeChar(
  { char, source, place, undrawnBefore }: WrittenChar,
  before: WrittenChar | undefined,
  { escapes }: WritingWay,
): string {
  switch (escapes) {
    case "kept": {
      const isAfterUndrawn = undrawnBefore !== undefined &&
        place !== undefined &&
        before?.place?.to === place.from - undrawnBefore.length;
      return isAfterUndrawn ? undrawnBefore + source : source;
    }
    case "needed":
      return char === "\n"
        ? LINE_BREAK_TAG
        : /[\\*_`[\]~<&|]/.test(char)
        ? escapeChar(char)
        : char;
    case "all":
      return char === "\n" ? LINE_BREAK_TAG : escapeAnyChar(char);
  }
}
