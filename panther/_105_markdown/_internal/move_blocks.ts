// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  isHolder,
  isItem,
  itemIndent,
  type MarkedBlock,
  type MarkedSource,
  type MarkedText,
  readLine,
  readLineParts,
} from "./marked_source.ts";
import type { SourceChange } from "./source_changes.ts";
import type { TextRange } from "./text_places.ts";

// The texts after a range, as they are held once its last text joins its first,
// and the changes that hold them so.
export type LeftTexts = {
  texts: MarkedText[];
  changes: SourceChange[];
  // The last lines of the blocks that end with the range.
  lastLines: number[];
};

// An item or a quote that began in the range ends with it, and what it holds
// after the range is held by the first text's in its place. With none there, an
// item's is held by neither, and a quote goes on.
export function leaveBlocks(
  marks: MarkedSource,
  { start, end }: TextRange,
): LeftTexts {
  const texts = marks.texts.slice(end.text + 1);
  const last = marks.texts[end.text];
  const first = marks.texts[start.text].marked.filter(isHolder);
  const held = last.marked.filter(isHolder);
  const apart = held.findIndex(({ key }, i) => key !== first[i]?.key);
  if (start.text === end.text || apart === -1) {
    return { texts, changes: [], lastLines: [] };
  }
  const holders = findHolders(first, held);
  const holderOf = new Map(held.map(({ key }, i) => [key, holders[i]]));
  const lastLines = held.slice(apart).map(({ markers }) => markers[0].lastLine);
  const lines = { from: last.lastLine + 1, to: lastLines[0] };
  return {
    texts: texts.map((text) => ({
      ...text,
      marked: text.marked.flatMap((block) =>
        holderOf.has(block.key) ? holderOf.get(block.key) ?? [] : block
      ),
    })),
    changes: indentLines(marks, lines, held, (depth) => {
      const holder = holders[depth];
      return holder && isItem(holder)
        ? itemIndent(marks, first, first.indexOf(holder))
        : 0;
    }),
    lastLines,
  };
}

// The changes that give what is in the items of `held` other indents, on the
// lines from `from` to `to`, both included.
export function indentLines(
  marks: MarkedSource,
  { from, to }: { from: number; to: number },
  held: MarkedBlock[],
  indentOf: (depth: number) => number,
): SourceChange[] {
  return marks.lines.flatMap((_, line) => {
    if (line < from || line > to || !/[^ \t]/.test(readLine(marks, line))) {
      return [];
    }
    const parts = readLineParts(marks, line, held);
    return held.flatMap((block, depth): SourceChange[] => {
      const { from, to, overhang } = parts[depth];
      const { firstLine, lastLine } = block.markers[0];
      const isIndented = isItem(block) && from < to && firstLine < line &&
        line <= lastLine;
      const indent = indentOf(depth);
      return isIndented && indent !== itemIndent(marks, held, depth)
        ? [{ from, to, insert: " ".repeat(indent + overhang) }]
        : [];
    });
  });
}

// The changes that take out the spaces that the line `from` is set in by inside
// `held`, from it and from the lines after it, up to `to`, that are set in as far.
export function outdentLines(
  marks: MarkedSource,
  { from: first, to: last }: { from: number; to: number },
  held: MarkedBlock[],
): SourceChange[] {
  const { source, lines } = marks;
  const changes: SourceChange[] = [];
  let setIn: number | undefined;
  for (let line = first; line <= last; line++) {
    const from = readLineParts(marks, line, held).at(-1)?.to ??
      lines[line].from;
    const text = source.slice(from, lines[line].to);
    const { length } = /^[ \t]*/.exec(text)![0];
    if (length === text.length) {
      continue;
    }
    setIn ??= length;
    if (setIn === 0 || length < setIn) {
      break;
    }
    changes.push({ from, to: from + setIn, insert: "" });
  }
  return changes;
}

// What each of `held` goes on as beside the blocks that hold the first text.
function findHolders(
  first: MarkedBlock[],
  held: MarkedBlock[],
): (MarkedBlock | undefined)[] {
  const holders: (MarkedBlock | undefined)[] = [];
  let at = 0;
  for (const block of held) {
    if (first[at] !== undefined && isItem(first[at]) === isItem(block)) {
      holders.push(first[at]);
      at++;
    } else if (isItem(block)) {
      holders.push(undefined);
    } else {
      holders.push(block);
      at = first.length;
    }
  }
  return holders;
}
