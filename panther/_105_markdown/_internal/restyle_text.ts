// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownCharStyle } from "../source_map.ts";
import { readDrawnTexts, readInk } from "./drawn_texts.ts";
import type { DrawnEdit, MadeEdit } from "./finish_edit.ts";
import type { MarkedSource } from "./marked_source.ts";
import { isMarkerPlace } from "./read_join.ts";
import { applyChanges, type SourceChange } from "./source_changes.ts";
import type { TextRange } from "./text_places.ts";
import {
  openPart,
  toWritingWays,
  writeChars,
  type WritingWay,
} from "./write_chars.ts";
import {
  isLineEnd,
  partEnd,
  partStart,
  readWrittenChars,
} from "./written_chars.ts";

// Gives a part of the texts another style. An emphasis ends with its text, so
// each text is written on its own.
export function restyleText(
  marks: MarkedSource,
  { start, end }: TextRange,
  style: Partial<MarkdownCharStyle>,
  selection: DrawnEdit["selection"],
): MadeEdit {
  const { source, texts } = marks;
  const restyled = texts.slice(start.text, end.text + 1).map((text, i) => {
    const chars = readWrittenChars(marks, text);
    const from = i === 0 ? start.char : 0;
    const to = start.text + i === end.text ? end.char : chars.length;
    const styled = chars.map((written, k) =>
      from <= k && k < to
        ? { ...written, style: { ...written.style, ...style } }
        : written
    );
    return { text, chars, styled, part: { from, to } };
  });
  const write = (way: WritingWay): SourceChange[] =>
    restyled.filter(({ part }) => part.from < part.to)
      .map(({ text, chars, styled, part }) => {
        const { from, to } = openPart(chars, part, way);
        return {
          from: partStart(chars, from, text.from),
          to: partEnd(chars, to, text.to),
          insert: writeChars(styled.slice(from, to), way, {
            isLineStart: from === 0 || isLineEnd(chars[from - 1]),
            isMarkerPlace: isMarkerPlace(text, chars.slice(0, from)),
          }),
        };
      });
  const ways = toWritingWays(
    source.slice(texts[start.text].from, texts[end.text].to),
    restyled.flatMap(({ chars }) => chars),
  );
  return {
    written: ways.values().map((way) => ({
      source: applyChanges(source, write(way)),
    })),
    drawn: {
      texts: [
        ...readDrawnTexts(texts.slice(0, start.text)),
        ...restyled.map(({ text: { marked }, styled }) => ({
          marked,
          ink: readInk(styled),
        })),
        ...readDrawnTexts(texts.slice(end.text + 1)),
      ],
      selection,
    },
  };
}
