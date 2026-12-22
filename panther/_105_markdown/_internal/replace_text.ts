// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownTypingStyle } from "../types.ts";
import {
  type DrawnPlace,
  type DrawnText,
  readDrawnTexts,
  readInk,
  toDrawnPlace,
} from "./drawn_texts.ts";
import type { MadeEdit } from "./finish_edit.ts";
import {
  headingMarkerOf,
  isAlone,
  isBlankLine,
  isHolder,
  lineTextStart,
  type MarkedBlock,
  type MarkedSource,
  type MarkedText,
  readLine,
  startsBlock,
  underlineOf,
} from "./marked_source.ts";
import {
  hasHashes,
  type Join,
  readJoin,
  readReplaced,
  type Replaced,
  toJoinedChars,
} from "./read_join.ts";
import { type SourceChange, toInsert } from "./source_changes.ts";
import type { TextRange } from "./text_places.ts";
import { toWrittenEdit, writeJoin } from "./write_join.ts";
import {
  isBlank,
  isLineEnd,
  splitLines,
  type WrittenChar,
} from "./written_chars.ts";

// Puts `typed` in place of a part of the texts. What is left of the last text
// joins the first one, on its line and in its block, and the texts between go.
export function replaceText(
  marks: MarkedSource,
  range: TextRange,
  typed: string,
  typingStyle: MarkdownTypingStyle = {},
): MadeEdit {
  const replaced = readReplaced(marks, range);
  const { first, last } = replaced;
  const { start, end } = range;
  const isBreaks = /^\n+$/.test(typed);
  const isUnderlined = underlineOf(first) !== undefined;
  const isAtEdge = isUnderlined
    ? start.char === first.chars.length
    : hasHashes(first) && end.char === 0 && first.chars.length > 0;
  if (isBreaks && first === last && isAtEdge) {
    return breakAroundHeading(replaced, typed);
  }
  const join = readJoin(replaced, typed, typingStyle);
  const { headLine, tailLine } = join;
  if (
    isUnderlined &&
    splitLines(toJoinedChars(join)).every(({ isBlank }) => isBlank)
  ) {
    return emptyHeading(replaced, typed);
  }
  return typed === "" && isBlank([...headLine, ...tailLine])
    ? emptyLine(replaced, join)
    : joinTexts(replaced, join);
}

// The line of a heading's `#`s holds its text whole, and its underline ends it,
// so a break before the one's text goes before the heading, and one after the
// other's goes after it.
function breakAroundHeading(replaced: Replaced, breaks: string): MadeEdit {
  const { marks, range, first, lineBreak } = replaced;
  const isAfter = underlineOf(first) !== undefined;
  const at = isAfter
    ? marks.lines[first.lastLine].to
    : headingMarkerOf(first.marked)!.from;
  const place = toDrawnPlace(range.start.text, []);
  return {
    written: [
      toWrittenEdit(replaced, [
        toInsert(at, lineBreak.repeat(breaks.length)),
      ]),
    ],
    drawn: {
      texts: readDrawnTexts(marks.texts),
      selection: isAfter
        ? { blankLine: first.lastLine + breaks.length }
        : { anchor: place, head: place },
    },
  };
}

// An underline with no text over it is a rule, so an empty heading has `#`s.
function emptyHeading(replaced: Replaced, breaks: string): MadeEdit {
  const { marks, range, first, last, lineBreak } = replaced;
  const hashes = "#".repeat(headingMarkerOf(first.marked)!.level);
  const edit = writeBlock(
    replaced,
    {
      from: lineTextStart(marks, first, first.firstLine),
      to: marks.lines[last.lastLine].to,
      insert: `${hashes} ${lineBreak.repeat(breaks.length)}`,
    },
    [{ marked: first.marked, ink: "" }],
    toDrawnPlace(range.start.text, []),
  );
  const selection = { blankLine: first.firstLine + breaks.length };
  return breaks === ""
    ? edit
    : { ...edit, drawn: { ...edit.drawn, selection } };
}

// What a deletion does with a line it leaves nothing on. The first line of an
// item, a quote, a heading or the markdown stays, with the caret on it, because
// the first three are drawn with nothing in them and what is typed there next
// takes the place of what was. Any other line draws nothing, so it goes, and the
// caret goes to the end of the line before.
function emptyLine(replaced: Replaced, join: Join): MadeEdit {
  const { marks, range, first, last } = replaced;
  const { lines, texts } = marks;
  const kept = join.kept.slice(0, join.kept.length - join.headLine.length);
  const rest = join.rest.slice(join.tailLine.length);
  const to = rest[0]?.place?.from ?? join.to;
  if (kept.length > 0) {
    const above = kept.slice(0, -1);
    const from = above.at(-1)?.place?.to ?? first.from;
    return joinTexts(replaced, toBareJoin(above, rest, { from, to }));
  }

  const from = lineTextStart(marks, first, first.firstLine);
  const lineAbove = lines.findLastIndex((_, line) =>
    line < first.firstLine && !isBlankLine(readLine(marks, line))
  );
  const before: MarkedText | undefined = texts[range.start.text - 1];
  if (startsBlock(first) || before?.lastLine !== lineAbove) {
    return joinTexts(replaced, toBareJoin([], rest, { from, to }));
  }

  const caret = toDrawnPlace(range.start.text - 1, before.chars);
  if (rest.length === 0) {
    return writeBlock(
      replaced,
      { from: lines[lineAbove].to, to: lines[last.lastLine].to, insert: "" },
      [],
      caret,
      before.firstLine,
    );
  }
  const edit = joinTexts(
    replaced,
    toBareJoin([], rest.slice(1), { from, to: rest[0].place!.to }),
  );
  return {
    ...edit,
    drawn: { ...edit.drawn, selection: { anchor: caret, head: caret } },
  };
}

function toBareJoin(
  kept: WrittenChar[],
  rest: WrittenChar[],
  { from, to }: { from: number; to: number },
): Join {
  const none = {
    spacesBefore: [],
    typed: [],
    spacesAfter: [],
    headLine: [],
    tailLine: [],
  };
  return { ...none, kept, rest, from, at: from, to };
}

// The replaced texts written by one change, which leaves `texts` in their place.
function writeBlock(
  replaced: Replaced,
  change: SourceChange,
  texts: DrawnText[],
  caret: DrawnPlace,
  firstLine?: number,
): MadeEdit {
  const { marks, range, left } = replaced;
  return {
    written: [
      toWrittenEdit(replaced, [change, ...left.changes], firstLine),
    ],
    drawn: {
      texts: [
        ...readDrawnTexts(marks.texts.slice(0, range.start.text)),
        ...texts,
        ...readDrawnTexts(left.texts),
      ],
      selection: { anchor: caret, head: caret },
    },
  };
}

function joinTexts(replaced: Replaced, join: Join): MadeEdit {
  const { marks, range, first, last, left } = replaced;
  const chars = toJoinedChars(join);
  const parts = splitTexts(
    first,
    chars,
    isAlone(marks, first, {
      marked: first.marked,
      lastLine: last.lastLine,
      others: [...marks.texts.slice(0, range.start.text), ...left.texts],
    }),
  );
  const caret = chars.length - join.rest.length - join.spacesAfter.length;
  const part = parts.findIndex(({ from, to }) => from <= caret && caret <= to);
  const place = part === -1 ? undefined : toDrawnPlace(
    range.start.text + part,
    chars.slice(parts[part].from, caret),
  );
  const lineEnds = chars.slice(0, caret).filter(isLineEnd);
  return {
    written: writeJoin(replaced, join),
    drawn: {
      texts: [
        ...readDrawnTexts(marks.texts.slice(0, range.start.text)),
        ...parts.map(({ from, to, marked }) => ({
          marked,
          ink: readInk(chars.slice(from, to)),
        })),
        ...readDrawnTexts(left.texts),
      ],
      selection: place
        ? { anchor: place, head: place }
        : { blankLine: first.firstLine + lineEnds.length },
    },
  };
}

type TextPart = { from: number; to: number; marked: MarkedBlock[] };

// The texts that `chars` are in the place of `text`. A blank line ends one, and
// the line of a heading's `#`s is one of its own. With no chars, a text that is
// alone in its item or quote is one all the same.
function splitTexts(
  text: MarkedText,
  chars: WrittenChar[],
  isOnlyText: boolean,
): TextPart[] {
  const marked = text.marked.filter(isHolder);
  const parts = splitLines(chars).reduce<TextPart[]>(
    (parts, { from, to, isBlank }, i) => {
      if (i === 0 && hasHashes(text)) {
        return [{ from, to, marked: text.marked }];
      }
      if (isBlank) {
        return parts;
      }
      const last = parts.at(-1);
      return last?.to === from - 1 && last.marked === marked
        ? [...parts.slice(0, -1), { ...last, to }]
        : [...parts, { from, to, marked }];
    },
    [],
  );
  if (underlineOf(text)) {
    return parts.map((part, i) =>
      i === parts.length - 1 ? { ...part, marked: text.marked } : part
    );
  }
  return parts.length === 0 && isOnlyText
    ? [{ from: 0, to: 0, marked }]
    : parts;
}
