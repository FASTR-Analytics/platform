// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type DrawnText,
  isSpace,
  readDrawnTexts,
  readInk,
  toDrawnPlace,
} from "./drawn_texts.ts";
import type { MadeEdit, WrittenEdit } from "./finish_edit.ts";
import {
  headingMarkerOf,
  lineIndexAt,
  type MarkedSource,
} from "./marked_source.ts";
import { applyChanges } from "./source_changes.ts";
import type { TextPlace } from "./text_places.ts";
import {
  openPart,
  toWritingWays,
  writeChars,
  type WritingWay,
} from "./write_chars.ts";
import {
  partEnd,
  partStart,
  readWrittenChars,
  splitLines,
  type WrittenChar,
} from "./written_chars.ts";

// Makes an escaped marker that is all its line holds before a place the marker,
// as a space typed there does. The rest of the text goes on in the block that
// makes, in the emphasis the marker was typed in, but after a heading's line or an
// empty one, which end the block. `undefined` where the line holds more, or is a
// heading's.
export function makeMarker(
  marks: MarkedSource,
  { text: index, char, offset }: TextPlace,
): MadeEdit | undefined {
  const { source, lines, texts } = marks;
  const text = texts[index];
  const { marked, lastLine } = text;
  const line = lineIndexAt(lines, offset);
  const escaped = ESCAPED_MARKER.exec(source.slice(lines[line].from, offset))
    ?.[1];
  if (escaped === undefined || headingMarkerOf(marked)) {
    return undefined;
  }
  const marker = escaped.replace("\\", "");
  const chars = readWrittenChars(marks, text);
  const start = char - marker.length;
  const rest = chars.slice(char);
  const [{ chars: onLine }] = splitLines(rest);
  const isEnded = marker.startsWith("#") ||
    onLine.every(({ char }) => isSpace(char));
  const made = {
    marked: [...marked, { key: `${offset} made`, kind: readKind(marker) }],
    ink: readInk(isEnded ? onLine : rest),
  };
  const toTexts = (chars: WrittenChar[]): DrawnText[] =>
    chars.length === 0 ? [] : [{ marked, ink: readInk(chars) }];
  const above = toTexts(chars.slice(0, Math.max(start - 1, 0)));
  const place = toDrawnPlace(index + above.length, []);
  const write = (way: WritingWay): WrittenEdit => {
    const { from, to } = openPart(chars, { from: start, to: char }, way);
    const lineStart = { isLineStart: true, isMarkerPlace: true };
    return {
      source: applyChanges(source, [{
        from: partStart(chars, from, text.from),
        to: partEnd(chars, to, text.to),
        insert: writeChars(chars.slice(from, start), way, lineStart) +
          `${marker} ` + writeChars(chars.slice(char, to), way, lineStart),
      }]),
      blockLines: { first: line, lasts: [isEnded ? line : lastLine] },
    };
  };
  return {
    written: toWritingWays(source.slice(text.from, text.to), chars).map(write),
    drawn: {
      texts: [
        ...readDrawnTexts(texts.slice(0, index)),
        ...above,
        made,
        ...toTexts(isEnded ? rest.slice(onLine.length + 1) : []),
        ...readDrawnTexts(texts.slice(index + 1)),
      ],
      selection: { anchor: place, head: place },
    },
  };
}

const ESCAPED_MARKER = /^[ \t>]*[*_]*(\\(?:[-+*>]|#{1,6})|\d{1,9}\\[.)])[*_]*$/;

function readKind(marker: string): string {
  switch (marker[0]) {
    case ">":
      return "blockquote";
    case "#":
      return `heading ${marker.length}`;
    case "-":
    case "+":
    case "*":
      return "bullet";
    default:
      return "numbered";
  }
}
