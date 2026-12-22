// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isSpace } from "./_internal/drawn_texts.ts";
import { findLineItem, readLineBlocks } from "./_internal/line_blocks.ts";
import {
  headingMarkerOf,
  isItem,
  lineIndexAt,
  readMarkedSource,
} from "./_internal/marked_source.ts";
import {
  findTextPlace,
  readJoinedStyle,
  readRange,
  readTextRange,
} from "./_internal/text_places.ts";
import type { MarkdownSourceMap, MarkdownTextChar } from "./source_map.ts";
import type { MarkdownLineMarks, MarkdownSelection } from "./types.ts";

// The word an offset is in or beside, the one after it where it is between two.
export function markdownWordAt(
  map: MarkdownSourceMap,
  offset: number,
): MarkdownSelection | undefined {
  const marks = readMarkedSource(map);
  const { from } = readRange(marks, { anchor: offset, head: offset });
  const place = findTextPlace(marks, from);
  if (place === undefined) {
    return undefined;
  }
  const { chars } = map.texts[place.text];
  const isInWord = (i: number) =>
    chars[i] !== undefined && !isSpace(chars[i].char);
  const isBeside = isInWord(place.char - 1) &&
    !/\s$/.test(map.source.slice(chars[place.char - 1].to, from));
  if (!isInWord(place.char) && !isBeside) {
    return undefined;
  }
  let first = place.char;
  while (isInWord(first - 1)) {
    first--;
  }
  let end = place.char;
  while (isInWord(end)) {
    end++;
  }
  return { anchor: chars[first].from, head: chars[end - 1].to };
}

// From the first drawn char to the last.
export function markdownVisibleBounds(
  { texts }: MarkdownSourceMap,
): MarkdownSelection | undefined {
  const chars = texts.flatMap(({ chars }) => chars)
    .filter(({ char }) => char !== "\n");
  const first = chars.at(0);
  const last = chars.at(-1);
  return first && last && { anchor: first.from, head: last.to };
}

// Whether every selected char has a style, or, at a caret, whether text typed
// there takes it. A space is in no style, because its emphasis draws nothing.
export function markdownSelectionHasStyle(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
  style: "bold" | "italic",
): boolean {
  const marks = readMarkedSource(map);
  const { from, to } = readRange(marks, selection);
  if (from === to) {
    const place = findTextPlace(marks, from);
    if (place === undefined) {
      return false;
    }
    const { chars } = map.texts[place.text];
    return readJoinedStyle(chars[place.char - 1], chars[place.char])
      .style[style];
  }
  const chars = readSelectedChars(map, selection).flat()
    .filter(({ char }) => !isSpace(char));
  return chars.length > 0 && chars.every((char) => char.style[style]);
}

// What a selection draws, with a line break between two texts.
export function markdownSelectedText(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): string {
  return readSelectedChars(map, selection)
    .map((chars) => chars.map(({ char }) => char).join(""))
    .join("\n");
}

// The marks of the line an offset is on. The list is that of the item the line is
// of.
export function markdownLineMarks(
  map: MarkdownSourceMap,
  offset: number,
): MarkdownLineMarks {
  const marks = readMarkedSource(map);
  const line = lineIndexAt(marks.lines, offset);
  const held = readLineBlocks(marks, line);
  const item = findLineItem(marks, line, held)?.markers[0];
  const text = marks.texts.find(({ firstLine, lastLine }) =>
    firstLine <= line && line <= lastLine
  );
  return {
    list: item?.type === "list-item" ? item.listType : undefined,
    headingLevel: headingMarkerOf(text?.marked ?? [])?.level ?? 0,
    quote: held.some((block) => !isItem(block)),
  };
}

// The selected chars of each text the selection is in.
function readSelectedChars(
  map: MarkdownSourceMap,
  selection: MarkdownSelection,
): MarkdownTextChar[][] {
  const marks = readMarkedSource(map);
  const range = readTextRange(marks, readRange(marks, selection));
  if (range === undefined) {
    return [];
  }
  const { start, end } = range;
  return map.texts.slice(start.text, end.text + 1).map(({ chars }, i) =>
    chars.slice(
      i === 0 ? start.char : 0,
      start.text + i === end.text ? end.char : chars.length,
    )
  );
}
