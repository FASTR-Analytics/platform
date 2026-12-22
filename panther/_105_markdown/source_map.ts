// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  firstLineOf,
  type MarkedLines,
  type SourceRun,
} from "./_internal/source_positions.ts";
import { parseMarkdownWithSource } from "./parser.ts";
import type {
  MarkdownInline,
  MarkdownItToken,
  ParsedMarkdownBlock,
  ParsedMarkdownListItem,
} from "./types.ts";

export type MarkdownSourceMap = {
  source: string;
  // False where it holds a table, a block image or a code block, which no edit
  // addresses.
  editable: boolean;
  // Each paragraph, heading, empty item and empty quote, in drawing order.
  texts: MarkdownTextUnit[];
  // Each quote, item and heading marker, in source order.
  markers: MarkdownMarker[];
};

export type MarkdownTextUnit = {
  // Its place in the parsed markdown: a block's index, then an item's or a
  // quoted block's, down to the text.
  path: number[];
  // The source it is written in. The caret of a text that draws no char goes
  // at `from`.
  from: number;
  to: number;
  chars: MarkdownTextChar[];
};

// A drawn char, a Unicode code point, and the source it was drawn from. A line
// break is a "\n".
export type MarkdownTextChar = {
  char: string;
  from: number;
  to: number;
  style: MarkdownCharStyle;
};

export type MarkdownCharStyle = {
  bold: boolean;
  italic: boolean;
  code: boolean;
  link?: { url: string };
};

// A quote has one on each of its lines that carries one; a heading underlined
// with `=` or `-` has its underline.
export type MarkdownMarker =
  & {
    // The place of the quote, item or heading it marks.
    path: number[];
    from: number;
    to: number;
    // The 0-based source lines of what it marks, both included. The blank lines
    // after an item are not of it.
    firstLine: number;
    lastLine: number;
  }
  & MarkedKind;

type MarkedKind =
  | { type: "blockquote" }
  | { type: "list-item"; listType: "bullet" | "numbered" }
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6 };

export function mapMarkdownSource(markdown: string): MarkdownSourceMap {
  const { blocks, tokens, tokenIndices, positions } = parseMarkdownWithSource(
    markdown,
  );
  const source = toReadSource(markdown, positions.read);
  const texts: MarkdownTextUnit[] = [];
  const markers: MarkdownMarker[] = [];
  let editable = true;

  const addMarkers = (
    path: number[],
    marked: ParsedMarkdownBlock | ParsedMarkdownListItem,
    kind: MarkedKind,
  ): MarkedLines => {
    const open = tokens[tokenIndices.get(marked)!];
    const lines = positions.marked.get(open)!;
    for (const marker of toMarkers(source, path, lines, kind)) {
      markers.push(marker);
    }
    return lines;
  };
  const addText = (
    path: number[],
    block: ParsedMarkdownBlock & { content: MarkdownInline[] },
    markerEnd?: number,
  ) => {
    const inline = tokens[tokenIndices.get(block)! + 1];
    const runs = positions.runs.get(inline.children!)!;
    texts.push(
      toTextUnit(source, path, block.content, inline, runs, markerEnd),
    );
  };
  const addHeldBlocks = (
    path: number[],
    held: ParsedMarkdownBlock[],
    { markers: [marker] }: MarkedLines,
  ) => {
    if (held.length === 0) texts.push(toEmptyTextUnit(source, path, marker.to));
    held.forEach((block, i) => addBlock([...path, i], block));
  };
  const addBlock = (path: number[], block: ParsedMarkdownBlock) => {
    switch (block.type) {
      case "paragraph":
        addText(path, block);
        break;
      case "heading": {
        const kind = { type: "heading", level: block.level } as const;
        const { markers: [{ from, to }] } = addMarkers(path, block, kind);
        addText(path, block, source.read[from] === "#" ? to : undefined);
        break;
      }
      case "blockquote": {
        const lines = addMarkers(path, block, { type: "blockquote" });
        addHeldBlocks(path, block.blocks, lines);
        break;
      }
      case "list": {
        const kind = { type: "list-item", listType: block.listType } as const;
        block.items.forEach((item, i) => {
          const itemPath = [...path, i];
          const lines = addMarkers(itemPath, item, kind);
          addHeldBlocks(itemPath, item.blocks, lines);
        });
        break;
      }
      case "horizontal-rule":
        break;
      default:
        editable = false;
    }
  };

  blocks.forEach((block, i) => addBlock([i], block));
  markers.sort((a, b) => a.from - b.from);
  return { source: markdown, editable, texts, markers };
}

// What markdown-it reads of a source.
type ReadSource = {
  read: string;
  lines: string[];
  lineEnds: number[];
  // The place in the source of an offset in `read`.
  placeOf: (offset: number) => number;
};

function toReadSource(source: string, read: string): ReadSource {
  const lines = read.split("\n");
  let end = -1;
  const lineEnds = lines.map((line) => end += line.length + 1);
  if (read.length === source.length) {
    return { read, lines, lineEnds, placeOf: (offset) => offset };
  }
  const places = Array.from({ length: source.length + 1 }, (_, i) => i)
    .filter((i) => source[i] !== "\n" || source[i - 1] !== "\r");
  return { read, lines, lineEnds, placeOf: (offset) => places[offset] };
}

function toMarkers(
  { placeOf }: ReadSource,
  path: number[],
  { markers, firstLine, lastLine }: MarkedLines,
  kind: MarkedKind,
): MarkdownMarker[] {
  return markers.map(({ from, to }) => ({
    ...kind,
    path,
    from: placeOf(from),
    to: placeOf(to),
    firstLine,
    lastLine,
  }));
}

// The text of an empty item, quote or heading goes after its marker and the one
// space a marker needs, where there is one.
function toEmptyTextUnit(
  { read, placeOf }: ReadSource,
  path: number[],
  markerEnd: number,
): MarkdownTextUnit {
  const hasSpace = read[markerEnd] === " " || read[markerEnd] === "\t";
  const at = placeOf(hasSpace ? markerEnd + 1 : markerEnd);
  return { path, from: at, to: at, chars: [] };
}

// `markerEnd` is where the `#`s before a heading's text end.
function toTextUnit(
  source: ReadSource,
  path: number[],
  content: MarkdownInline[],
  inline: MarkdownItToken,
  runs: SourceRun[],
  markerEnd?: number,
): MarkdownTextUnit {
  if (inline.content === "") {
    // A paragraph has no content where it is no-break spaces and markdown-it
    // trims them.
    const end = markerEnd ?? source.lineEnds[inline.map![0]];
    return toEmptyTextUnit(source, path, end);
  }
  const offsets = readInlineOffsets(source, inline, markerEnd);
  const toRange = (first: number, last: number): SourceRange => ({
    from: source.placeOf(offsets[first]),
    to: source.placeOf(offsets[last] + 1),
  });
  const drawn = runs.flatMap(({ length, from, to }) =>
    Array.from(
      { length },
      (_, i) =>
        to === undefined ? toRange(from + i, from + i) : toRange(from, to - 1),
    )
  );
  return {
    path,
    ...toRange(0, offsets.length - 1),
    chars: toTextChars(content, drawn),
  };
}

type SourceRange = { from: number; to: number };

// The place in `read` of each char of an inline token's content. What follows a
// heading's `#`s is cut at both ends; any other text is lines, each of which
// ends as its line in `read` does, but for the spaces trimmed from the last.
function readInlineOffsets(
  { read, lines, lineEnds }: ReadSource,
  inline: MarkdownItToken,
  markerEnd?: number,
): number[] {
  const { content } = inline;
  if (markerEnd !== undefined) {
    return countFrom(read.indexOf(content[0], markerEnd), content.length);
  }
  const firstLine = firstLineOf(inline, lines);
  const inlineLines = content.split("\n");
  return inlineLines.flatMap((line, i) => {
    const lineEnd = lineEnds[firstLine + i];
    const end = i < inlineLines.length - 1
      ? lineEnd
      : read.lastIndexOf(line[line.length - 1], lineEnd - 1) + 1;
    const indent = /^[ \t]*/.exec(line)![0];
    const start = end - line.length + indent.length;
    return [
      ...readIndentOffsets(read, indent, start),
      ...countFrom(start, end - start + 1),
    ];
  }).slice(0, content.length);
}

function countFrom(start: number, length: number): number[] {
  return Array.from({ length }, (_, i) => start + i);
}

// The place of each char of an indent that ends at `end`. markdown-it writes
// what it leaves of a tab as spaces, each of which is that tab.
function readIndentOffsets(
  read: string,
  indent: string,
  end: number,
): number[] {
  let at = end - 1;
  return [...indent].reverse()
    .map((char) => read[at] === char ? at-- : at)
    .reverse();
}

// `drawn` is the source of each UTF-16 unit the inlines draw.
function toTextChars(
  content: MarkdownInline[],
  drawn: SourceRange[],
): MarkdownTextChar[] {
  let end = 0;
  return content.flatMap((inline) => {
    const style = toCharStyle(inline);
    const text = inline.type === "break" ? "\n" : inline.text;
    return [...text].map((char) => {
      const { from } = drawn[end];
      end += char.length;
      return { char, from, to: drawn[end - 1].to, style };
    });
  });
}

function toCharStyle(inline: MarkdownInline): MarkdownCharStyle {
  const emphasis = inline.type === "link" || inline.type === "code-inline"
    ? inline.style
    : inline.type;
  return {
    bold: emphasis === "bold" || emphasis === "bold-italic",
    italic: emphasis === "italic" || emphasis === "bold-italic",
    code: inline.type === "code-inline" ||
      (inline.type === "link" && inline.code === true),
    ...(inline.type === "link" ? { link: { url: inline.url } } : {}),
  };
}
