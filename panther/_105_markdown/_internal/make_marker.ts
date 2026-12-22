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
import type { MadeEdit } from "./finish_edit.ts";
import {
  headingMarkerOf,
  lineIndexAt,
  type MarkedSource,
} from "./marked_source.ts";
import { applyChanges } from "./source_changes.ts";
import type { TextPlace } from "./text_places.ts";

// Makes an escaped marker that is all its line holds before a place the marker,
// as a space typed there does. The rest of the text goes on in the block that
// makes, but after a heading's line or an empty one, which end the block.
// `undefined` where the line holds more, or is a heading's.
export function makeMarker(
  marks: MarkedSource,
  { text: index, offset }: TextPlace,
): MadeEdit | undefined {
  const { source, lines, texts } = marks;
  const { marked, chars, lastLine } = texts[index];
  const line = lineIndexAt(lines, offset);
  const { from: lineStart, to: lineEnd } = lines[line];
  const escaped = ESCAPED_MARKER.exec(source.slice(lineStart, offset))?.[1];
  if (escaped === undefined || headingMarkerOf(marked)) {
    return undefined;
  }
  const marker = escaped.replace("\\", "");
  const from = offset - escaped.length;
  const above = chars.filter(({ to }) => to <= lineStart).slice(0, -1);
  const onLine = chars.filter(({ from, to }) =>
    from >= offset && to <= lineEnd
  );
  const below = chars.filter(({ from }) => from > lineEnd);
  const lineBreak = chars.filter(({ from }) => from === lineEnd);
  const isEnded = marker.startsWith("#") ||
    onLine.every(({ char }) => isSpace(char));
  const made = {
    marked: [...marked, { key: `${from} made`, kind: readKind(marker) }],
    ink: readInk(isEnded ? onLine : [...onLine, ...lineBreak, ...below]),
  };
  const toTexts = (chars: typeof above): DrawnText[] =>
    chars.length === 0 ? [] : [{ marked, ink: readInk(chars) }];
  const place = toDrawnPlace(index + toTexts(above).length, []);
  return {
    written: [{
      source: applyChanges(source, [
        { from, to: offset, insert: `${marker} ` },
      ]),
      blockLines: { first: line, lasts: [isEnded ? line : lastLine] },
    }],
    drawn: {
      texts: [
        ...readDrawnTexts(texts.slice(0, index)),
        ...toTexts(above),
        made,
        ...toTexts(isEnded ? below : []),
        ...readDrawnTexts(texts.slice(index + 1)),
      ],
      selection: { anchor: place, head: place },
    },
  };
}

const ESCAPED_MARKER = /^[ \t>]*(\\(?:[-+*>]|#{1,6})|\d{1,9}\\[.)])$/;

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
