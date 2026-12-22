// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { type DrawnText, readDrawnTexts, toDrawnPlace } from "./drawn_texts.ts";
import type { DrawnEdit, MadeEdit, WrittenEdit } from "./finish_edit.ts";
import {
  isAlone,
  isBlankLine,
  isEmptyBlock,
  isItem,
  itemIndent,
  type MarkedBlock,
  type MarkedSource,
  type MarkedText,
  readLine,
  readLineParts,
  underlineOf,
} from "./marked_source.ts";
import { indentLines, outdentLines } from "./move_blocks.ts";
import { applyChanges, type SourceChange, toInsert } from "./source_changes.ts";
import { findMarkerEscape } from "./write_chars.ts";
import { readWrittenChars, toDrawnString } from "./written_chars.ts";

// Takes a text out of the block at `depth` of those it is in. An item ends, and
// what it holds goes where the item was; a quote goes on without the text; and a
// heading is a paragraph.
export function takeOffMarker(
  marks: MarkedSource,
  index: number,
  depth: number,
): MadeEdit {
  const text = marks.texts[index];
  const block = text.marked[depth];
  const drawn = dropBlock(marks, index, block);
  switch (block.markers[0].type) {
    case "heading":
      return { written: takeOffHeading(marks, text), drawn };
    case "list-item":
      return { written: takeOffItem(marks, text, depth), drawn };
    case "blockquote":
      return { written: [takeOffQuote(marks, text, depth)], drawn };
  }
}

function takeOffHeading(marks: MarkedSource, text: MarkedText): WrittenEdit[] {
  const { source, lines } = marks;
  const { firstLine, lastLine } = text;
  if (underlineOf(text)) {
    const above = lastLine - 1;
    const change = {
      from: lines[above].to,
      to: lines[lastLine].to,
      insert: "",
    };
    return [{
      source: applyChanges(source, [change]),
      blockLines: { first: firstLine, lasts: [above] },
    }];
  }
  const [{ from }] = text.marked.at(-1)!.markers;
  const write = (escapes: SourceChange[]): WrittenEdit => ({
    source: applyChanges(source, [
      { from, to: text.from, insert: "" },
      ...escapes,
      { from: text.to, to: lines[lastLine].to, insert: "" },
    ]),
    blockLines: { first: firstLine, lasts: [lastLine] },
  });
  // Text after `#`s can start as a marker does.
  const chars = readWrittenChars(marks, text);
  const at = findMarkerEscape(toDrawnString(chars));
  const marker = at === undefined ? undefined : chars[at];
  return marker?.place && marker.source === marker.char
    ? [write([]), write([toInsert(marker.place.from, "\\")])]
    : [write([])];
}

// What the item holds can be set in further than its text is, which an item that
// comes to be above it would hold.
function takeOffItem(
  marks: MarkedSource,
  text: MarkedText,
  depth: number,
): WrittenEdit[] {
  const held = text.marked.slice(0, depth + 1);
  const { firstLine: first, lastLine: last } = held[depth].markers[0];
  const { from, to } = readLineParts(marks, first, held)[depth];
  const isMiddle = [-1, 1].every((step) =>
    hasSibling(marks, held[depth], step)
  );
  const lines = { from: first + 1, to: last };
  const indented = indentLines(
    marks,
    lines,
    held,
    (at) => at === depth ? 0 : itemIndent(marks, held, at),
  );
  return [[], outdentLines(marks, lines, held)].map((outdented) => ({
    source: applyChanges(marks.source, [
      { from, to, insert: "" },
      ...[...indented, ...outdented].toSorted((a, b) => a.from - b.from),
    ]),
    blockLines: { first, lasts: [last] },
    // What is typed next on the line of an empty item is no more of the text
    // above.
    blankLines: isMiddle || isEmptyBlock(text)
      ? { before: true, after: isMiddle }
      : undefined,
  }));
}

function hasSibling(
  { blocks }: MarkedSource,
  { markers: [{ path }] }: MarkedBlock,
  step: number,
): boolean {
  const sibling = [...path.slice(0, -1), path.at(-1)! + step].join();
  return blocks.some((block) => block.key === sibling && isItem(block));
}

function takeOffQuote(
  marks: MarkedSource,
  text: MarkedText,
  depth: number,
): WrittenEdit {
  const block = text.marked[depth];
  const lines = marks.lines.map((_, line) => line);
  // The blank lines beside the text go with it, where they are all that is left
  // of the quote there.
  const { firstLine, lastLine } = block.markers[0];
  const holdsMore = (from: number, to: number) =>
    lines.slice(from, to).some((line) => !isBlankLine(readLine(marks, line)));
  const first = holdsMore(firstLine, text.firstLine)
    ? text.firstLine
    : firstLine;
  const last = holdsMore(text.lastLine + 1, lastLine + 1)
    ? text.lastLine
    : lastLine;
  return {
    source: applyChanges(
      marks.source,
      lines.slice(first, last + 1).map((line) => {
        const { from, to } = readLineParts(marks, line, text.marked)[depth];
        return { from, to, insert: "" };
      }),
    ),
    blockLines: { first, lasts: [last] },
    blankLines: isEmptyBlock(text) ? { before: true, after: false } : undefined,
  };
}

// What the texts draw with a block taken off one of them: an item with all that
// it holds, a heading, or a quote that others can be in before the text and
// after it, which are two quotes then.
function dropBlock(
  marks: MarkedSource,
  index: number,
  block: MarkedBlock,
): DrawnEdit {
  const { texts } = marks;
  const text = texts[index];
  const isIn = ({ marked }: MarkedText) =>
    marked.some(({ key }) => key === block.key);
  const isCut = !isItem(block) && texts.slice(0, index).some(isIn);
  const drop = (text: DrawnText, i: number): DrawnText => ({
    ...text,
    marked: text.marked.flatMap((other) => {
      if (other.key !== block.key) {
        return other;
      }
      return i === index || isItem(block)
        ? []
        : isCut && i > index
        ? { ...other, key: `${other.key} after` }
        : other;
    }),
  });
  const drawn = readDrawnTexts(texts).map(drop);
  // An empty one was drawn by the block, or is by what is left empty with it.
  const isDrawn = !isEmptyBlock(text) || isAlone(marks, text, {
    marked: text.marked.filter((other) => other !== block),
    lastLine: text.lastLine,
    others: drawn.filter((_, i) => i !== index),
  });
  const place = toDrawnPlace(index, []);
  return isDrawn
    ? { texts: drawn, selection: { anchor: place, head: place } }
    : {
      texts: drawn.filter((_, i) => i !== index),
      selection: { blankLine: text.firstLine },
    };
}
