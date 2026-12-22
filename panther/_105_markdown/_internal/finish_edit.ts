// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { mapMarkdownSource } from "../source_map.ts";
import type { MarkdownEdit, MarkdownSelection } from "../types.ts";
import {
  type DrawnPlace,
  type DrawnText,
  drawsTheSame,
  findDrawnPlace,
  holdsTheSame,
  readDrawnTexts,
} from "./drawn_texts.ts";
import {
  isBlankLine,
  readLineEnd,
  readMarkedSource,
  readSourceLines,
  type SourceLine,
} from "./marked_source.ts";
import {
  applyChanges,
  smallestChanges,
  type SourceChange,
  toInsert,
} from "./source_changes.ts";

// An edit as it is made: what the markdown draws after it, and sources that may
// draw that, the one nearest to what its author wrote first.
export type MadeEdit = { written: Iterable<WrittenEdit>; drawn: DrawnEdit };

export type DrawnEdit = {
  texts: DrawnText[];
  // A caret on a line that draws nothing is at the end of that line, by its
  // index in the source as it was written.
  selection: { anchor: DrawnPlace; head: DrawnPlace } | { blankLine: number };
};

export type WrittenEdit = {
  source: string;
  // The first line of what it wrote and the lines it can end at, where a blank
  // line can be what the source lacks. An edit inside a line has none.
  blockLines?: { first: number; lasts: number[] };
  // Where a blank line has to stand though the markdown would draw the same
  // without.
  blankLines?: { before: boolean; after: boolean };
};

// Every edit ends here: in the first source that draws what it says it draws, as
// it was written or with blank lines around that.
export function finishEdit(
  source: string,
  { written, drawn: { texts, selection } }: MadeEdit,
): MarkdownEdit | undefined {
  const tried = new Set<string>();
  for (const edit of written) {
    for (const { source: next, inserted } of toSpacedSources(edit)) {
      if (tried.has(next)) {
        continue;
      }
      tried.add(next);
      const map = mapMarkdownSource(next);
      const marks = readMarkedSource(map);
      const drawn = readDrawnTexts(marks.texts);
      if (!map.editable || !holdsTheSame(drawn, texts)) {
        continue;
      }
      if (!drawsTheSame(drawn, texts)) {
        // What differs is inside a line, which no blank line changes.
        break;
      }
      if ("blankLine" in selection) {
        const { to } = readSourceLines(edit.source)[selection.blankLine];
        return toEdit(source, next, toCaret(to + inserted));
      }
      return toEdit(source, next, {
        anchor: findDrawnPlace(marks, selection.anchor),
        head: findDrawnPlace(marks, selection.head),
      });
    }
  }
  return undefined;
}

export function toEdit(
  before: string,
  after: string,
  selection: MarkdownSelection,
): MarkdownEdit {
  return { changes: smallestChanges(before, after), selection };
}

export function toCaret(offset: number): MarkdownSelection {
  return { anchor: offset, head: offset };
}

// The source as it was written, and then with a blank line where CommonMark
// would read two blocks as one: before a line under a line of text, as an empty
// item needs, and after a line above one. A line with nothing after its item's
// marker has no blank line after it instead, because CommonMark ends the item
// there. `inserted` is the length of what goes before the lines written.
export function* toSpacedSources(
  { source, blockLines, blankLines }: WrittenEdit,
): Generator<{ source: string; inserted: number }> {
  if (blockLines === undefined) {
    yield { source, inserted: 0 };
    return;
  }
  const { first, lasts } = blockLines;
  const written = readWrittenLines(source);
  const choices = blankLines
    ? [
      [
        ...(blankLines.before ? [first] : []),
        ...(blankLines.after ? [lasts[0] + 1] : []),
      ].filter((line) =>
        [line - 1, line].every((line) =>
          line === first || !isBlankLine(written.texts[line] ?? "")
        )
      ).map((line) => toBlankLine(written, line, countQuotes(written, line))),
    ]
    : toChoices([
      toBlankLines(written, first),
      ...lasts.map((last) => toGapAfter(written, last)),
    ]);
  for (const changes of choices) {
    const above = changes.find(({ from, to }) =>
      from === to && from === written.lines[first].from
    );
    yield {
      source: applyChanges(source, changes),
      inserted: above?.insert.length ?? 0,
    };
  }
}

type WrittenLines = {
  lines: SourceLine[];
  texts: string[];
  lineEnd: string;
};

const LINE_MARKERS = /^(?:[ \t>]|(?:[-+*]|\d{1,9}[.)])(?=[ \t]|$))*/;

function readWrittenLines(source: string): WrittenLines {
  const lines = readSourceLines(source);
  return {
    lines,
    texts: lines.map(({ from, to }) => source.slice(from, to)),
    lineEnd: readLineEnd(source),
  };
}

// The blank lines that can part a line from the one before it. One carries the
// quote markers of both, where it parts what the quote holds, or fewer, where it
// parts two quotes: always fewer beside a line with quote markers alone, which
// is blank in its quote already.
function toBlankLines(written: WrittenLines, line: number): SourceChange[] {
  const beside = [line - 1, line].map((line) => written.texts[line] ?? "");
  if (beside.some((text) => /^[ \t]*$/.test(text))) {
    return [];
  }
  const shared = countQuotes(written, line);
  const most = beside.some(isBlankLine) ? shared - 1 : shared;
  return Array.from(
    { length: most + 1 },
    (_, i) => toBlankLine(written, line, most - i),
  );
}

function toBlankLine(
  { lines, texts, lineEnd }: WrittenLines,
  line: number,
  quotes: number,
): SourceChange {
  const markers = new RegExp(`^(?:[ \\t]*>){${quotes}}`).exec(texts[line])![0];
  return toInsert(lines[line].from, markers + lineEnd);
}

function toGapAfter(written: WrittenLines, line: number): SourceChange[] {
  const { lines, texts } = written;
  const text = texts[line];
  const isMarkers = !isBlankLine(text) && LINE_MARKERS.exec(text)![0] === text;
  const countMarkers = (text: string) => text.split(">").length;
  // A quote that starts below the marker is what its item holds.
  const next = texts.findIndex((below, i) =>
    i > line &&
    (!isBlankLine(below) || countMarkers(below) > countMarkers(text))
  );
  return isMarkers && next > line + 1
    ? [{ from: lines[line].to, to: lines[next - 1].to, insert: "" }]
    : toBlankLines(written, line + 1);
}

// The quotes that hold both a line and the one before it. One that starts after
// an item's marker does not hold the line before.
function countQuotes({ texts }: WrittenLines, line: number): number {
  const above = LINE_MARKERS.exec(texts[line - 1])![0];
  const below = /^[ \t>]*/.exec(texts[line])![0];
  return Math.min(
    ...[above, below].map((markers) => markers.split(">").length - 1),
  );
}

// At most one of each, the choices of fewer first.
function toChoices<T>(all: T[][]): T[][] {
  return all.reduce<T[][]>(
    (choices, options) => [
      ...choices,
      ...options.flatMap((option) =>
        choices.map((choice) => [...choice, option])
      ),
    ],
    [[]],
  ).toSorted((a, b) => a.length - b.length);
}
