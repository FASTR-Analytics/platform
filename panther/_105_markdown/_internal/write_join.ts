// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { WrittenEdit } from "./finish_edit.ts";
import {
  type MarkedText,
  readSourceLines,
  underlineOf,
} from "./marked_source.ts";
import { outdentLines } from "./move_blocks.ts";
import {
  isMarkerPlace,
  type Join,
  type Replaced,
  toJoinedChars,
} from "./read_join.ts";
import { applyChanges, type SourceChange, toInsert } from "./source_changes.ts";
import {
  escapeWholly,
  findMarkerEscape,
  openPart,
  toWritingWays,
  writeChars,
  type WritingWay,
} from "./write_chars.ts";
import {
  isLineEnd,
  isStyled,
  losesRun,
  partEnd,
  partStart,
  splitLines,
  toDrawnString,
  type WrittenChar,
} from "./written_chars.ts";

// The sources that may draw a join, the nearest to its author's first: the
// chars put in or taken out where they are, then the part around them where
// emphasis, code or a link is open written anew, then more of the text.
export function* writeJoin(
  replaced: Replaced,
  join: Join,
): Generator<WrittenEdit> {
  const { marks, first, last, lineBreak, left } = replaced;
  const isMerge = first !== last;
  if (!isMerge) {
    for (const changes of changeInPlace(replaced, join)) {
      yield toWrittenEdit(replaced, changes);
    }
  }
  const source = marks.source.slice(first.from, last.to);
  const ways = toWritingWays(source, toJoinedChars(join));
  for (
    const written of isMerge ? [join] : [join, startLines(join, lineBreak)]
  ) {
    for (const outdent of [[], outdentNext(replaced)]) {
      for (const way of ways) {
        yield toWrittenEdit(
          replaced,
          [
            ...writeAround(replaced, written, way),
            ...(isMerge ? [endMergedText(replaced, written)] : []),
            ...left.changes,
            ...outdent,
          ].toSorted((a, b) => a.from - b.from),
        );
      }
    }
  }
}

// The source with `changes` made, in which the replaced texts, and the blocks
// that end with them, can end a block. `firstLine` is the first line written.
export function toWrittenEdit(
  { marks, first, last, left }: Replaced,
  changes: SourceChange[],
  firstLine = first.firstLine,
): WrittenEdit {
  const source = applyChanges(marks.source, changes);
  const added = readSourceLines(source).length - marks.lines.length;
  const lasts = new Set([last.lastLine, ...left.lastLines]);
  return {
    source,
    blockLines: {
      first: firstLine,
      lasts: [...lasts].map((line) => line + added),
    },
  };
}

// The typed chars where the caret is or on either side of the markers there, as
// they are and then wholly escaped; and then with a backslash before a char that
// the edit makes syntax.
function* changeInPlace(
  { first, firstChars }: Replaced,
  join: Join,
): Generator<SourceChange[]> {
  const { kept, typed, rest, from, to } = join;
  if (typed.length === 0 && firstChars.length === 0) {
    // What the text writes draws nothing, as an image does.
    yield [{ from, to, insert: "" }];
    return;
  }
  const restStart = firstChars.length - rest.length;
  // A run that loses every char would leave its markers around nothing.
  if (losesRun(firstChars, { from: kept.length, to: restStart })) {
    return;
  }
  const removed = firstChars.slice(kept.length, restStart).map(({ place }) => ({
    ...place!,
    insert: "",
  }));
  const write = (typed: WrittenChar[], at: number): SourceChange[] => [
    toInsert(at, toLead(first) + typed.map(({ source }) => source).join("")),
    ...removed,
  ];
  const places = removed.length > 0 ? [removed[0].from] : readPlaces(join);
  for (const chars of [typed, escapeWholly(typed)]) {
    for (const place of places) {
      yield write(chars, place);
    }
  }
  for (const at of findNewSyntax(join, isMarkerPlace(first, kept))) {
    yield [...write(typed, places[0]), toInsert(at, "\\")].toSorted((a, b) =>
      a.from - b.from
    );
  }
}

// Where typed chars can go: where the caret is, or on either side of the markers
// there. A break at an end of code or a link goes outside it first, because it
// draws the same inside, where what is typed next would be part of that.
function readPlaces(
  { typed, headLine, tailLine, from, at, to }: Join,
): number[] {
  const isInRun = (char: WrittenChar | undefined) =>
    char !== undefined && isStyled(char);
  const [isAfterRun, isBeforeRun] = [headLine.at(-1), tailLine[0]].map(isInRun);
  const isBetween = typed[0]?.char === "\n" && isAfterRun !== isBeforeRun;
  const outside = isBetween ? [isAfterRun ? to : from] : [];
  return [...new Set([...outside, at, to, from])];
}

// Where a char that its author wrote comes to be syntax: a marker at the start
// of its line, the `#` that ends a heading's, or the start of the next line,
// which can be a marker or a table's second.
function findNewSyntax(join: Join, canHoldMarker: boolean): number[] {
  const { headLine, spacesBefore, typed, spacesAfter, tailLine, rest } = join;
  const line = [
    ...splitLines([...headLine, ...spacesBefore, ...typed]).at(-1)!.chars,
    ...spacesAfter,
    ...tailLine,
  ];
  const next = splitLines(rest).at(1)?.chars ?? [];
  const marker = findMarkerEscape(toDrawnString(line));
  const nextMarker = findMarkerEscape(toDrawnString(next)) ??
    next.findIndex(({ char }) => /[:|]/.test(char));
  const found = [
    canHoldMarker && marker !== undefined ? line[marker] : undefined,
    !canHoldMarker && line.at(-1)?.char === "#" ? line.at(-1) : undefined,
    next[nextMarker],
  ];
  return found.flatMap((char) =>
    char?.place && char.source === char.char ? [char.place.from] : []
  );
}

function writeAround(
  { marks, first, last }: Replaced,
  join: Join,
  way: WritingWay,
): SourceChange[] {
  const { source, lines } = marks;
  const chars = toJoinedChars(join);
  const start = join.kept.length;
  const end = chars.length - join.rest.length;
  // The line before a blank one takes no backslash at its end.
  const isAfterLine = [start - 1, start].every((i) =>
    chars[i] !== undefined && isLineEnd(chars[i])
  );
  const { from, to } = openPart(chars, {
    from: isAfterLine ? start - 1 : start,
    to: end,
  }, way);
  const before = chars.slice(0, from);
  const after = chars.slice(to);
  const startAnew = (chars: WrittenChar[]): SourceChange[] =>
    chars.filter(isLineEnd).flatMap(({ place, source: written }) =>
      written === source.slice(place!.from, place!.to)
        ? []
        : [{ ...place!, insert: written }]
    );
  // With the `#`s that can end a heading's line, which text can come to be by.
  const isToLineEnd = after.length === 0 && way.escapes !== "kept";
  const lastLine = lines.findLast(({ from }) => from <= last.to)!;
  return [
    ...startAnew(before),
    {
      from: from === start ? join.from : partStart(chars, from, first.from),
      to: isToLineEnd
        ? lastLine.to
        : to === end
        ? join.to
        : partEnd(chars, to, last.to),
      insert: toLead(first) + writeChars(chars.slice(from, to), way, {
        isLineStart: from === 0 || isLineEnd(chars[from - 1]),
        isMarkerPlace: isMarkerPlace(first, before),
      }),
    },
    ...startAnew(after),
  ];
}

// What ends the block that a text joins is that block's, its underline or
// nothing, and not what ended the text's own.
function endMergedText(
  { marks, first, last, lineBreak }: Replaced,
  { rest, to }: Join,
): SourceChange {
  const { source, lines } = marks;
  const underline = underlineOf(first);
  return {
    from: rest.length === 0 ? to : last.to,
    to: lines[last.lastLine].to,
    insert: underline
      ? lineBreak + source.slice(underline.from, underline.to)
      : "",
  };
}

// A line that carries its quote or its item on without the marker or the indent
// needs it where a blank line comes to stand before it.
function startLines(join: Join, lineBreak: string): Join {
  const start = (char: WrittenChar) =>
    isLineEnd(char) ? { ...char, source: lineBreak } : char;
  return { ...join, kept: join.kept.map(start), rest: join.rest.map(start) };
}

// Takes out the spaces that its author set the next block in by, which can put it
// in an item that comes to end before it.
function outdentNext({ marks, range, last }: Replaced): SourceChange[] {
  const next: MarkedText | undefined = marks.texts[range.end.text + 1];
  if (next === undefined) {
    return [];
  }
  const own = next.marked.findIndex(({ key }, i) =>
    key !== last.marked[i]?.key
  );
  const shared = own === -1 ? next.marked : next.marked.slice(0, own);
  const line = next.marked[own]?.markers[0].firstLine ?? next.firstLine;
  return outdentLines(
    marks,
    { from: line, to: marks.lines.length - 1 },
    shared,
  );
}

// A marker with no space after it needs one before a text.
function toLead({ chars, from, marked }: MarkedText): string {
  const isBare = chars.length === 0 &&
    marked.some(({ markers: [{ to }] }) => to === from);
  return isBare ? " " : "";
}
