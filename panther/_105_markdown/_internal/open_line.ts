// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { mapMarkdownSource } from "../source_map.ts";
import { drawsTheSame, readDrawnTexts, readInk } from "./drawn_texts.ts";
import { type MadeEdit, toSpacedSources } from "./finish_edit.ts";
import {
  headingMarkerOf,
  isBlankLine,
  isEmptyBlock,
  isHolder,
  isItem,
  itemIndent,
  lineIndexAt,
  type MarkedSource,
  readLine,
  readLineEnd,
  readLineMarkers,
  readMarkedSource,
} from "./marked_source.ts";
import { applyChanges, type SourceChange, toInsert } from "./source_changes.ts";
import {
  findTextPlace,
  type TextPlace,
  type TextRange,
} from "./text_places.ts";

// A line that no text is on has no place for a char, and what a char there would
// be part of is CommonMark's to say: more of the text above, or a text of its
// own in the quote or the item the line is in. So a letter is written on the
// line and parsed, for an edit to replace.
export function openLine(
  marks: MarkedSource,
  offset: number,
): { marks: MarkedSource; range: TextRange } | undefined {
  for (const { change, at, line } of writeLetter(marks, offset)) {
    const spaced = toSpacedSources({
      source: applyChanges(marks.source, [change]),
      blockLines: { first: line, lasts: [line] },
    });
    for (const { source, inserted } of spaced) {
      const map = mapMarkdownSource(source);
      const opened = readMarkedSource(map);
      const start = findTextPlace(opened, at + inserted);
      if (map.editable && start && addsLine(marks, opened, start)) {
        const end = {
          ...start,
          char: start.char + 1,
          offset: start.offset + LETTER.length,
        };
        return { marks: opened, range: { start, end } };
      }
    }
  }
  return undefined;
}

// Breaks typed on a line that no text is on: more of such lines after it.
export function breakLine(
  marks: MarkedSource,
  offset: number,
  breaks: string,
): MadeEdit {
  const { source, lines, texts } = marks;
  const line = lineIndexAt(lines, offset);
  const lineBreak = readLineEnd(source) + readNextLineStart(marks, line);
  const insert = toInsert(lines[line].to, lineBreak.repeat(breaks.length));
  return {
    written: [{ source: applyChanges(source, [insert]) }],
    drawn: {
      texts: readDrawnTexts(texts),
      selection: { blankLine: line + breaks.length },
    },
  };
}

const LETTER = "x";

type WrittenLetter = { change: SourceChange; at: number; line: number };

function writeLetter(marks: MarkedSource, offset: number): WrittenLetter[] {
  const { source, lines } = marks;
  const line = lineIndexAt(lines, offset);
  const { from, to } = lines[line];
  const text = readLine(marks, line);
  const markersEnd = readLineMarkers(marks, line).at(-1)?.to ?? from;
  const write = (change: SourceChange, line: number): WrittenLetter => ({
    change,
    at: change.from + change.insert.length - LETTER.length,
    line,
  });
  if (source.slice(markersEnd, to).trim() !== "") {
    // After a rule, or after all the lines of what draws nothing, as HTML does.
    return [line, findUndrawnEnd(marks, line)].map((last) => {
      const start = readLineEnd(source) + readNextLineStart(marks, last);
      return write(toInsert(lines[last].to, start + LETTER), last + 1);
    });
  }
  if (!isBlankLine(text)) {
    // More than one space after an item's marker would set its text further in
    // than what it holds.
    const at = Math.max(offset, markersEnd);
    const space = at === markersEnd ? " " : "";
    return [
      write(toInsert(at, space + LETTER), line),
      write({ from: markersEnd, to, insert: ` ${LETTER}` }, line),
    ];
  }
  // The line's indent can make what is written on it code, and with none it can
  // end the items that the texts around it are in.
  const [quotes] = /^(?:[ \t]*>[ \t]?)*/.exec(text)!;
  return [
    write(toInsert(Math.max(offset, from + quotes.length), LETTER), line),
    write({ from, to, insert: quotes + LETTER }, line),
    write({ from, to, insert: readLineStart(marks, line) + LETTER }, line),
  ];
}

// The last of the lines from `line` on that are not blank and hold no text.
function findUndrawnEnd(marks: MarkedSource, line: number): number {
  const { lines, texts } = marks;
  const next = lines.findIndex((_, i) =>
    i > line &&
    (/^[ \t]*$/.test(readLine(marks, i)) ||
      texts.some(({ firstLine, lastLine }) => firstLine <= i && i <= lastLine))
  );
  return next === -1 ? lines.length - 1 : next - 1;
}

// What starts a line in the quotes and items it is among the lines of.
function readLineStart(marks: MarkedSource, line: number): string {
  const held = marks.blocks.filter((block) => {
    const { firstLine, lastLine } = block.markers[0];
    return isHolder(block) && firstLine <= line && line <= lastLine;
  });
  return held.map((block, depth) =>
    isItem(block) ? " ".repeat(itemIndent(marks, held, depth)) : "> "
  ).join("");
}

// What starts a line after `line` in the quotes and items that hold both.
function readNextLineStart(marks: MarkedSource, line: number): string {
  const { from, to } = marks.lines[line];
  const start = marks.blocks.filter(isItem).reduce(
    (start, { markers: [marker] }) =>
      marker.from >= from && marker.to <= to
        ? start.slice(0, marker.from - from) +
          " ".repeat(marker.to - marker.from) + start.slice(marker.to - from)
        : start,
    readLine(marks, line),
  );
  return /^[ \t>]*/.exec(start)![0];
}

// Whether what `opened` draws is what `marks` does, with the letter alone in a
// text or on a line that ends one.
function addsLine(
  marks: MarkedSource,
  opened: MarkedSource,
  { text, char }: TextPlace,
): boolean {
  const { chars, marked } = opened.texts[text];
  const isLastLine = char === chars.length - 1 &&
    (char === 0 || chars[char - 1].char === "\n");
  if (!isLastLine || headingMarkerOf(marked)) {
    return false;
  }
  const drawn = readDrawnTexts(marks.texts);
  const before = readDrawnTexts(opened.texts.slice(0, text));
  const after = readDrawnTexts(opened.texts.slice(text + 1));
  const joined = { marked, ink: readInk(chars.slice(0, -1)) };
  const isAdded = drawsTheSame([...before, ...after], drawn);
  const isFilled = marks.texts[text] !== undefined &&
    isEmptyBlock(marks.texts[text]);
  return char === 0 && isAdded ||
    (char > 0 || isFilled) &&
      drawsTheSame([...before, joined, ...after], drawn);
}
