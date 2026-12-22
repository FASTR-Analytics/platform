// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MarkdownMarker,
  MarkdownSourceMap,
  MarkdownTextChar,
  MarkdownTextUnit,
} from "../source_map.ts";

// What an edit reads of a source map: its texts with the blocks that hold each,
// and the source by lines.
export type MarkedSource = {
  source: string;
  lines: SourceLine[];
  texts: MarkedText[];
  // Each quote, item and heading, in source order.
  blocks: MarkedBlock[];
};

// A line of a source, without what ends it.
export type SourceLine = { from: number; to: number };

export type MarkedText = MarkdownTextUnit & {
  // The quotes and items that hold it and the heading it is, outermost first.
  marked: MarkedBlock[];
  // The lines of its block, a heading's underline among them.
  firstLine: number;
  lastLine: number;
};

// A quote, an item or a heading.
export type MarkedBlock = {
  // Its place in the markdown, which no other has.
  key: string;
  kind: string;
  markers: MarkdownMarker[];
};

// The part of a line that a quote or an item takes: its marker and the space
// after it, or the indent of what it holds. `overhang` is how many columns of a
// tab that ends it are not its own.
export type LinePart = { from: number; to: number; overhang: number };

export function readMarkedSource(map: MarkdownSourceMap): MarkedSource {
  const { source, texts, markers } = map;
  const lines = readSourceLines(source);
  const blocks = new Map<string, MarkedBlock>();
  for (const marker of markers) {
    const key = marker.path.join();
    const block = blocks.get(key);
    if (block) {
      block.markers.push(marker);
    } else {
      blocks.set(key, { key, kind: markedKind(marker), markers: [marker] });
    }
  }
  return {
    source,
    lines,
    blocks: [...blocks.values()],
    texts: texts.map((text) => {
      const marked = text.path.flatMap((_, i) =>
        blocks.get(text.path.slice(0, i + 1).join()) ?? []
      );
      const lastLine = lineIndexAt(lines, text.to);
      return {
        ...text,
        marked,
        firstLine: lineIndexAt(lines, text.from),
        lastLine: Math.max(
          lastLine,
          headingMarkerOf(marked)?.lastLine ?? lastLine,
        ),
      };
    }),
  };
}

export function readSourceLines(source: string): SourceLine[] {
  const ends = [...source.matchAll(/\r\n?|\n/g)];
  return [...ends, undefined].map((end, i) => ({
    from: i === 0 ? 0 : ends[i - 1].index + ends[i - 1][0].length,
    to: end?.index ?? source.length,
  }));
}

export function lineIndexAt(lines: SourceLine[], offset: number): number {
  let low = 0;
  let high = lines.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (lines[middle].from <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
}

export function readLine({ source, lines }: MarkedSource, line: number) {
  return source.slice(lines[line].from, lines[line].to);
}

// The markers on a line, in source order.
export function readLineMarkers(
  { lines, blocks }: MarkedSource,
  line: number,
): MarkdownMarker[] {
  const { from, to } = lines[line];
  return blocks.flatMap(({ markers }) => markers)
    .filter((marker) => marker.from >= from && marker.to <= to)
    .toSorted((a, b) => a.from - b.from);
}

// A line with nothing after its quote markers.
export function isBlankLine(line: string): boolean {
  return /^[ \t>]*$/.test(line);
}

// Whether a text is an empty item, quote or heading, which its marker alone
// draws.
export function isEmptyBlock({ marked, path, from, to }: MarkedText): boolean {
  return from === to && marked.at(-1)?.key === path.join();
}

// Whether nothing stands before a text in the quote or the item that holds it,
// or in the markdown.
export function startsBlock({ marked, path }: MarkedText): boolean {
  return path.at(-1) === 0 || marked.at(-1)?.key === path.join();
}

export function isItem({ markers: [{ type }] }: MarkedBlock): boolean {
  return type === "list-item";
}

// Whether a block holds others, as a quote and an item do and a heading does
// not.
export function isHolder({ markers: [{ type }] }: MarkedBlock): boolean {
  return type !== "heading";
}

// Whether the innermost quote or item that holds a text holds nothing else: none
// of `others`, and no rule before the text or after `lastLine`. `marked` is what
// holds the text, where an edit has taken it out of a block.
export function isAlone(
  marks: MarkedSource,
  { path }: MarkedText,
  { marked, lastLine, others }: {
    marked: MarkedBlock[];
    lastLine: number;
    others: { marked: { key: string }[] }[];
  },
): boolean {
  const holder = marked.findLast(isHolder);
  if (holder === undefined) {
    return false;
  }
  const { path: holderPath, lastLine: holderEnd } = holder.markers[0];
  const isFirst = path.slice(holderPath.length).every((index) => index === 0);
  const isLast = marks.lines.every((_, line) =>
    line <= lastLine || line > holderEnd || isBlankLine(readLine(marks, line))
  );
  return isFirst && isLast &&
    others.every(({ marked }) => marked.every(({ key }) => key !== holder.key));
}

export function headingMarkerOf(
  marked: MarkedBlock[],
): (MarkdownMarker & { type: "heading" }) | undefined {
  const marker = marked.at(-1)?.markers[0];
  return marker?.type === "heading" ? marker : undefined;
}

// The underline that makes a text a heading, in place of `#`s before it.
export function underlineOf(text: MarkedText): MarkdownMarker | undefined {
  const marker = headingMarkerOf(text.marked);
  return marker && marker.from > text.from ? marker : undefined;
}

// Where a char is written from, the backslash that escapes it included.
export function writtenStart(
  source: string,
  chars: MarkdownTextChar[],
  index: number,
): number {
  const { from } = chars[index];
  const isEscaped = source[from - 1] === "\\" &&
    from > (chars[index - 1]?.to ?? 0);
  return isEscaped ? from - 1 : from;
}

// Where what a text writes on one of its lines starts, after the quote markers,
// the item's marker or indent and the heading's `#`s.
export function lineTextStart(
  marks: MarkedSource,
  text: MarkedText,
  line: number,
): number {
  const heading = headingMarkerOf(text.marked);
  if (heading && heading.from < text.from) {
    return Math.min(heading.to + 1, text.from);
  }
  // Spaces after the first that follows an item's marker are the item's by
  // CommonMark, and before a text by what an author sees.
  const item = text.marked.at(-1)?.markers[0];
  if (item?.type === "list-item" && item.firstLine === line) {
    return Math.min(item.to + 1, text.from);
  }
  const start = readLineParts(marks, line, text.marked).at(-1)?.to ??
    marks.lines[line].from;
  return line === text.firstLine ? Math.min(start, text.from) : start;
}

// Where what a text writes on one of its lines ends, with the spaces after it and
// without the `#`s that can close a heading.
export function lineTextEnd(
  { source, lines }: MarkedSource,
  { marked, from, to }: MarkedText,
  line: number,
): number {
  const lineEnd = lines[line].to;
  const heading = headingMarkerOf(marked);
  const closing = heading && heading.from < from
    ? /^([ \t]*)#+[ \t]*$/.exec(source.slice(to, lineEnd))
    : null;
  return closing ? to + closing[1].length : lineEnd;
}

// What ends a line that an edit writes. "\n" after a "\r" would end no line of
// its own.
export function readLineEnd(source: string): string {
  return source.includes("\r") ? "\r\n" : "\n";
}

// A break in a text: a line's end, and what the quotes and items that hold the
// text put before it on the next line.
export function readLineBreak(
  { source, lines }: MarkedSource,
  text: MarkedText,
): string {
  const { from } = lines[text.firstLine];
  const heading = headingMarkerOf(text.marked);
  const to = heading && heading.from < text.from ? heading.from : text.from;
  const itemMarkers = text.marked.flatMap(({ markers: [marker] }) =>
    marker.type === "list-item" && marker.from >= from ? marker : []
  );
  const prefix = itemMarkers.reduce(
    (prefix, marker) =>
      prefix.slice(0, marker.from - from) +
      " ".repeat(marker.to - marker.from) + prefix.slice(marker.to - from),
    source.slice(from, to),
  );
  const space = itemMarkers.at(-1)?.to === to ? " " : "";
  return readLineEnd(source) + prefix + space;
}

// The part of a line that each of the quotes and items in `marked`, outermost
// first, takes.
export function readLineParts(
  marks: MarkedSource,
  line: number,
  marked: MarkedBlock[],
): LinePart[] {
  const { source, lines } = marks;
  const held = marked.filter(isHolder);
  return held.reduce<LinePart[]>((parts, { markers }, depth) => {
    const last = parts.at(-1);
    const from = last?.to ?? lines[line].from;
    const marker = markers.find((marker) =>
      marker.from >= from && marker.from <= lines[line].to
    );
    if (marker?.type === "list-item") {
      return [...parts, {
        from,
        to: itemTextStart(marks, marker),
        overhang: 0,
      }];
    }
    if (marker) {
      const isSpaced = /[ \t]/.test(source[marker.to] ?? "");
      const to = isSpaced ? marker.to + 1 : marker.to;
      return [...parts, { from, to, overhang: 0 }];
    }
    const indent = isItem(held[depth]) ? itemIndent(marks, held, depth) : 0;
    return [...parts, readIndent(marks, line, from, indent, last?.overhang)];
  }, []);
}

// How many columns the text of the item at `depth` is in from what holds the
// item.
export function itemIndent(
  marks: MarkedSource,
  marked: MarkedBlock[],
  depth: number,
): number {
  const [marker] = marked[depth].markers;
  const line = marker.firstLine;
  const holder = readLineParts(marks, line, marked.slice(0, depth)).at(-1);
  const to = itemTextStart(marks, marker);
  return columnOf(marks, line, to) + (to === marker.to ? 1 : 0) -
    columnOf(marks, line, holder?.to ?? marks.lines[line].from);
}

const TAB_STOP = 4;

function markedKind(marker: MarkdownMarker): string {
  switch (marker.type) {
    case "blockquote":
      return "blockquote";
    case "list-item":
      return marker.listType;
    case "heading":
      return `heading ${marker.level}`;
  }
}

// After the marker and the spaces that follow it, of which one alone is its own
// where nothing follows them, or code.
function itemTextStart(
  { source, lines }: MarkedSource,
  { to, firstLine }: MarkdownMarker,
): number {
  const rest = source.slice(to, lines[firstLine].to);
  const { length } = /^[ \t]*/.exec(rest)![0];
  return length === rest.length || length > TAB_STOP
    ? to + Math.min(length, 1)
    : to + length;
}

function readIndent(
  marks: MarkedSource,
  line: number,
  from: number,
  width: number,
  overhang = 0,
): LinePart {
  const { source, lines } = marks;
  const start = columnOf(marks, line, from) - overhang;
  let to = from;
  while (
    to < lines[line].to && /[ \t]/.test(source[to]) &&
    columnOf(marks, line, to) - start < width
  ) {
    to++;
  }
  const taken = columnOf(marks, line, to) - start;
  return { from, to, overhang: Math.max(0, taken - width) };
}

function columnOf(
  { source, lines }: MarkedSource,
  line: number,
  offset: number,
): number {
  return [...source.slice(lines[line].from, offset)].reduce(
    (column, char) =>
      column + (char === "\t" ? TAB_STOP - column % TAB_STOP : 1),
    0,
  );
}
