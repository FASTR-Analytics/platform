// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { type DrawnText, readDrawnTexts, toDrawnPlace } from "./drawn_texts.ts";
import type { DrawnEdit, MadeEdit, WrittenEdit } from "./finish_edit.ts";
import {
  headingMarkerOf,
  isBlankLine,
  lineIndexAt,
  type MarkedSource,
  readLine,
  readLineMarkers,
} from "./marked_source.ts";
import { replaceText } from "./replace_text.ts";
import { applyChanges } from "./source_changes.ts";
import {
  countTrimmedSpaces,
  findTextPlace,
  type SourceRange,
  toEndPlace,
  toStartPlace,
} from "./text_places.ts";

// These take out lines that no text is on, blank ones and rules, and leave the
// texts as they are drawn. The one blank line that parts two paragraphs is what
// draws them as two, so without it the second is more lines of the first.

// Back from such a line to the end of the text before it.
export function takeOutLinesBefore(
  marks: MarkedSource,
  line: number,
): MadeEdit {
  const { lines, texts } = marks;
  const index = texts.findLastIndex(({ lastLine }) => lastLine < line);
  const to = lines[line].to;
  if (index === -1) {
    return takeOut(marks, [{ from: 0, to }], { first: 0, lasts: [0] }, {
      blankLine: 0,
    });
  }
  const { chars, firstLine, lastLine } = texts[index];
  const place = toDrawnPlace(index, chars);
  const selection = { anchor: place, head: place };
  const joined = joinParagraphs(marks, index, line);
  return joined
    ? { ...joined, drawn: { ...joined.drawn, selection } }
    : takeOut(marks, [{ from: lines[lastLine].to, to }], {
      first: firstLine,
      lasts: [lastLine],
    }, selection);
}

// A rule, or what else a line holds that draws no text.
export function takeOutUndrawn(marks: MarkedSource, line: number): MadeEdit {
  const { to } = marks.lines[line];
  return takeOut(
    marks,
    readUndrawnStarts(marks, line).map((from) => ({ from, to })),
    { first: line, lasts: [line] },
    { blankLine: line },
  );
}

// On from such a line to the next text, or a rule where the line is one.
export function takeOutLinesAfter(
  marks: MarkedSource,
  line: number,
): MadeEdit | undefined {
  const { lines, texts } = marks;
  if (holdsUndrawn(marks, line)) {
    return takeOutUndrawn(marks, line);
  }
  const index = texts.findIndex(({ firstLine }) => firstLine > line);
  if (index === -1) {
    const edit = takeOutRulesAfter(marks, line, { blankLine: line });
    return edit && {
      ...edit,
      drawn: {
        ...edit.drawn,
        texts: [...edit.drawn.texts, ...readEmptiedBlock(marks, line)],
      },
    };
  }
  const { firstLine, marked } = texts[index];
  // An item's marker can be on a line before its text.
  const next = Math.min(
    firstLine,
    ...marked.map(({ markers }) => markers[0].firstLine)
      .filter((markerLine) => markerLine > line),
  );
  const place = toDrawnPlace(index, []);
  return joinParagraphs(marks, index - 1, line) ?? takeOut(
    marks,
    [{ from: lines[line].from, to: lines[next].from }],
    { first: line, lasts: [line] },
    { anchor: place, head: place },
  );
}

// The lines before the first text, where a rule is among them, and those after a
// line.
export function takeOutRulesBefore(
  marks: MarkedSource,
  index: number,
): MadeEdit | undefined {
  const { lines, texts } = marks;
  const { firstLine } = texts[index];
  const place = toDrawnPlace(index, []);
  return hasRule(marks, 0, firstLine)
    ? takeOut(
      marks,
      [{ from: 0, to: lines[firstLine].from }],
      { first: 0, lasts: [0] },
      { anchor: place, head: place },
    )
    : undefined;
}

export function takeOutRulesAfter(
  marks: MarkedSource,
  line: number,
  selection: DrawnEdit["selection"],
): MadeEdit | undefined {
  const { source, lines } = marks;
  return hasRule(marks, line + 1, lines.length)
    ? takeOut(
      marks,
      [{ from: lines[line].to, to: source.length }],
      { first: line, lasts: [line] },
      selection,
    )
    : undefined;
}

// Between two offsets with no char between them. A rule goes whole, and the line
// of a text stays whole.
export function takeOutBetween(
  marks: MarkedSource,
  { from, to }: SourceRange,
): MadeEdit {
  const { lines, texts } = marks;
  const first = lineIndexAt(lines, from);
  const last = lineIndexAt(lines, to);
  const start = findTextPlace(marks, from);
  const end = findTextPlace(marks, to);
  if (start === undefined) {
    const span = { first, lasts: [first] };
    if (end) {
      const place = toDrawnPlace(end.text, []);
      const range = { from: lines[first].from, to: lines[last].from };
      return takeOut(marks, [range], span, { anchor: place, head: place });
    }
    const starts = isBlankLine(readLine(marks, first))
      ? [from]
      : readUndrawnStarts(marks, first);
    const until = isBlankLine(readLine(marks, last)) ? to : lines[last].to;
    return takeOut(
      marks,
      starts.map((from) => ({ from, to: until })),
      span,
      { blankLine: first },
    );
  }
  const { chars, firstLine } = texts[start.text];
  const drawn = toDrawnPlace(start.text, chars.slice(0, start.char));
  const spaces = drawn.spaces + countTrimmedSpaces(marks, start);
  const place = { ...drawn, spaces };
  return takeOut(
    marks,
    [{ from, to }],
    { first: firstLine, lasts: [first] },
    { anchor: place, head: place },
  );
}

// A paragraph and the next, which `line` alone parts, made one.
function joinParagraphs(
  marks: MarkedSource,
  index: number,
  line: number,
): MadeEdit | undefined {
  const [above, below] = marks.texts.slice(Math.max(index, 0), index + 2);
  const isParted = above?.lastLine === line - 1 &&
    below?.firstLine === line + 1 &&
    above.path.slice(0, -1).join() === below.path.slice(0, -1).join() &&
    [above, below].every(({ marked, from, to }) =>
      headingMarkerOf(marked) === undefined && from < to
    );
  return isParted
    ? replaceText(marks, {
      start: toEndPlace(marks, index),
      end: toStartPlace(marks, index + 1),
    }, "\n")
    : undefined;
}

// The item or the quote that starts on a line no text is on, as it is drawn once
// nothing follows the line.
function readEmptiedBlock(marks: MarkedSource, line: number): DrawnText[] {
  const { blocks } = marks;
  const block = blocks.findLast(({ markers: [{ firstLine }] }) =>
    firstLine === line
  );
  return block === undefined ? [] : [{
    marked: blocks.filter(({ key }) => `${block.key},`.startsWith(`${key},`)),
    ink: "",
  }];
}

// Whether a line that no text is on holds more than markers.
export function holdsUndrawn(marks: MarkedSource, line: number): boolean {
  const [from] = readUndrawnStarts(marks, line);
  return from < marks.lines[line].to;
}

// Where what goes with a rule on a line can start: after the line's markers, or
// at one of them, the innermost first, because an item or a quote that holds the
// rule alone goes with it.
function readUndrawnStarts(marks: MarkedSource, line: number): number[] {
  const { source, lines } = marks;
  const { from, to } = lines[line];
  const markers = readLineMarkers(marks, line);
  const markersEnd = markers.at(-1)?.to ?? from;
  const { length } = /^[ \t]*/.exec(source.slice(markersEnd, to))![0];
  return [
    markersEnd + length,
    ...markers.map((marker) => marker.from).toReversed(),
    from,
  ];
}

function hasRule(marks: MarkedSource, from: number, to: number): boolean {
  return marks.lines.slice(from, to).some((_, i) =>
    !isBlankLine(readLine(marks, from + i))
  );
}

// The first of the ranges that leaves the texts as they are drawn is taken out.
function takeOut(
  { source, texts }: MarkedSource,
  ranges: SourceRange[],
  blockLines: WrittenEdit["blockLines"],
  selection: DrawnEdit["selection"],
): MadeEdit {
  return {
    written: ranges.map((range) => ({
      source: applyChanges(source, [{ ...range, insert: "" }]),
      blockLines,
    })),
    drawn: { texts: readDrawnTexts(texts), selection },
  };
}
