// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  CustomMarkdownStyleOptions,
  FigureInputs,
  ImageInputs,
  TableDataTransformed,
  TableInputs,
} from "./deps.ts";
import {
  MARKDOWN_TABLE_COLUMN_DIMENSION,
  MARKDOWN_TABLE_ROW_DIMENSION,
} from "./deps.ts";
import {
  codeSpan,
  type EmphasisRun,
  EMPTY_LINK,
  encodeEdgeWhitespace,
  escapeMarkdownText,
  type InlineEmphasis,
  LINE_BREAK_TAG,
  linkDestination,
  longestBacktickRun,
  markersOf,
  nestedEmphasisString,
  separateEmphasisString,
} from "./_internal/write_inlines.ts";
import { parseMarkdown } from "./parser.ts";
import type {
  FigureMap,
  ImageMap,
  MarkdownInline,
  MarkdownRendererInput,
  ParsedMarkdownBlock,
  ParsedMarkdownListItem,
} from "./types.ts";

export type ConvertedPageContent =
  | MarkdownRendererInput
  | TableInputs
  | ImageInputs
  | FigureInputs;

export type ContentGroup = {
  type: "text" | "table" | "image";
  blocks: ParsedMarkdownBlock[];
};

export function groupMarkdownBlocksByContentType(
  blocks: ParsedMarkdownBlock[],
): ContentGroup[] {
  const groups: ContentGroup[] = [];
  let currentTextGroup: ParsedMarkdownBlock[] = [];

  for (const block of blocks.flatMap(cutAroundTablesAndImages)) {
    if (block.type === "table" || block.type === "image") {
      if (currentTextGroup.length > 0) {
        groups.push({ type: "text", blocks: currentTextGroup });
        currentTextGroup = [];
      }

      groups.push({
        type: block.type,
        blocks: [block],
      });
    } else {
      currentTextGroup.push(block);
    }
  }

  if (currentTextGroup.length > 0) {
    groups.push({ type: "text", blocks: currentTextGroup });
  }

  return groups;
}

// A list that holds a table or an image, at any depth, is cut around it. What
// the item holds after it follows as blocks of the text, because markdown has
// no item without a marker; an item with nothing before it is not drawn, and
// the items after it keep their numbers. One in a quote stays there.
function cutAroundTablesAndImages(
  block: ParsedMarkdownBlock,
): ParsedMarkdownBlock[] {
  if (block.type !== "list") {
    return [block];
  }
  const parts: ParsedMarkdownBlock[] = [];
  let items: ParsedMarkdownListItem[] = [];
  let firstIndex = 0;
  block.items.forEach((item, i) => {
    const blocks = item.blocks.flatMap(cutAroundTablesAndImages);
    const at = blocks.findIndex(({ type }) =>
      type === "table" || type === "image"
    );
    if (at === -1) {
      items.push(item);
      return;
    }
    if (at > 0) {
      items.push({ ...item, blocks: blocks.slice(0, at) });
    }
    parts.push(...listOfItems(block, firstIndex, items), ...blocks.slice(at));
    items = [];
    firstIndex = i + 1;
  });
  return [...parts, ...listOfItems(block, firstIndex, items)];
}

export type ParsedMarkdownList = ParsedMarkdownBlock & { type: "list" };

// The part of a list that holds `items`, the first of which is at `firstIndex`
// in it: none where there are no items.
export function listOfItems(
  list: ParsedMarkdownList,
  firstIndex: number,
  items: ParsedMarkdownListItem[],
): ParsedMarkdownList[] {
  if (items.length === 0) {
    return [];
  }
  const part = { items, line: items[0].line };
  return [
    list.listType === "numbered"
      ? { ...list, ...part, start: list.start + firstIndex }
      : { ...list, ...part },
  ];
}

export function contentGroupToPageContentItem(
  group: ContentGroup,
  images?: ImageMap,
  figures?: FigureMap,
  style?: CustomMarkdownStyleOptions,
): ConvertedPageContent | undefined {
  if (group.type === "table") {
    const block = group.blocks[0];
    if (block.type !== "table") {
      return undefined;
    }
    const tableData = convertMarkdownTableToTableData(block);
    const nCols = tableData.cols?.groups[0].cols.length ?? 0;
    return {
      figureType: "table",
      data: tableData,
      columnWidths: Array(nCols).fill("auto"),
      style: getTableAlignStyle(block.align),
    };
  }

  if (group.type === "image") {
    const block = group.blocks[0];
    if (block.type !== "image") {
      return undefined;
    }
    const imageSrc = block.src;
    if (!imageSrc) {
      return undefined;
    }

    if (figures) {
      const figureInputs = figures.get(imageSrc);
      if (figureInputs) {
        return figureInputs;
      }
    }

    if (images) {
      const imageData = images.get(imageSrc);
      if (imageData) {
        return {
          image: imageData.dataUrl,
          width: imageData.width,
          height: imageData.height,
        };
      }
    }

    return undefined;
  }

  return { markdown: markdownBlocksToSource(group.blocks), style };
}

export function markdownBlockToPageContentItem(
  block: ParsedMarkdownBlock,
  images?: ImageMap,
  figures?: FigureMap,
  style?: CustomMarkdownStyleOptions,
): ConvertedPageContent | undefined {
  const type = block.type === "table" || block.type === "image"
    ? block.type
    : "text";
  return contentGroupToPageContentItem(
    { type, blocks: [block] },
    images,
    figures,
    style,
  );
}

function convertMarkdownTableToTableData(
  block: ParsedMarkdownBlock & { type: "table" },
): TableDataTransformed {
  // GFM tables have exactly one header row (markdown-it emits one thead tr).
  const headers = block.header?.[0] || [];
  const rows = block.rows || [];

  const colHeaders = headers.map((cell) => inlineContentToPlainText(cell));
  const dataRows = rows.map((row) =>
    row.map((cell) => inlineContentToPlainText(cell))
  );

  return {
    isTransformed: true,
    cols: {
      dimension: MARKDOWN_TABLE_COLUMN_DIMENSION,
      groups: [{
        id: undefined,
        label: undefined,
        cols: colHeaders.map((header, index) => ({
          id: header,
          label: header,
          index,
        })),
      }],
    },
    rows: {
      dimension: MARKDOWN_TABLE_ROW_DIMENSION,
      groups: [{
        id: undefined,
        label: undefined,
        rows: dataRows.map((_row, index) => ({
          id: String(index),
          label: undefined,
          index,
        })),
      }],
    },
    aoa: dataRows,
  };
}

// A custom style rather than data, so an app-level tableCells /
// tableColHeaders func still supplies every other field per column.
function getTableAlignStyle(
  align: (AlignH | undefined)[] | undefined,
): TableInputs["style"] {
  if (!align) {
    return undefined;
  }
  const alignAt = (i: number | undefined) =>
    i === undefined ? {} : { alignH: align[i] };
  return {
    content: {
      tableCells: { func: (info) => alignAt(info.i_col) },
      tableColHeaders: { func: (info) => alignAt(info.index) },
    },
  };
}

// A source that parses to `blocks`, but for two things that draw nothing: the
// seam between two inlines of one style, and a code block that ends without a
// line break.
export function markdownBlocksToSource(blocks: ParsedMarkdownBlock[]): string {
  return blockRunToSource(blocks);
}

// `itemMarker` is the marker of the item the blocks start.
function blockRunToSource(
  blocks: ParsedMarkdownBlock[],
  itemMarker?: ListMarker,
): string {
  let marker = itemMarker;
  return blocks.map((block) => {
    if (block.type !== "list") {
      marker = undefined;
      return blockToSource(block);
    }
    marker = getListMarker(block.listType, marker);
    return listToSource(block, marker);
  }).join("\n\n");
}

type ListMarker = "-" | "*" | "." | ")";

// The other marker than the one before it: a list after a list of its type
// would carry it on, and three empty items that start each other (`- - - `)
// would be a rule.
function getListMarker(
  listType: ParsedMarkdownList["listType"],
  before: ListMarker | undefined,
): ListMarker {
  if (listType === "bullet") {
    return before === "-" ? "*" : "-";
  }
  return before === "." ? ")" : ".";
}

// CommonMark reads a number of more digits as text.
const MAX_LIST_NUMBER = 999_999_999;

function listToSource(list: ParsedMarkdownList, marker: ListMarker): string {
  return list.items.map((item, i) => {
    const start = list.listType === "numbered"
      ? `${Math.min(list.start + i, MAX_LIST_NUMBER)}${marker} `
      : `${marker} `;
    return start + blockRunToSource(item.blocks, marker)
      .replace(/\n(?!\n)/g, `\n${" ".repeat(start.length)}`);
  }).join("\n\n");
}

function blockToSource(
  block: Exclude<ParsedMarkdownBlock, { type: "list" }>,
): string {
  switch (block.type) {
    case "heading":
      return `${"#".repeat(block.level)} ${contentToOneLine(block.content)}`;

    case "paragraph": {
      const source = contentToSource(block.content);
      // Nothing is no paragraph, and a tag alone on a line starts HTML.
      return source === "" || source === LINE_BREAK_TAG
        ? EMPTY_LINK + source
        : source;
    }

    case "blockquote":
      return markdownBlocksToSource(block.blocks)
        .split("\n")
        .map((line) => line === "" ? ">" : `> ${line}`)
        .join("\n");

    case "horizontal-rule":
      // `- ---` is a rule and no item.
      return "___";

    case "code-block": {
      const fence = "`".repeat(Math.max(3, longestBacktickRun(block.code) + 1));
      const lineEnd = block.code === "" || block.code.endsWith("\n")
        ? ""
        : "\n";
      return `${fence}\n${block.code}${lineEnd}${fence}`;
    }

    case "image":
      return `![${block.alt}](${linkDestination(block.src)})`;

    case "table":
      return tableToMarkdown(block);
  }
}

function tableToMarkdown(
  block: ParsedMarkdownBlock & { type: "table" },
): string {
  const header = block.header?.[0] ?? [];
  const rows = block.rows ?? [];
  const nCols = Math.max(header.length, ...rows.map((row) => row.length));
  const columns = Array.from({ length: nCols }, (_, i) => i);
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const row = (cells: MarkdownInline[][]) =>
    line(columns.map((i) => tableCellToMarkdown(cells[i] ?? [])));
  return [
    row(header),
    line(columns.map((i) => alignmentRule(block.align?.[i]))),
    ...rows.map(row),
  ].join("\n");
}

// The splitting of a row into cells takes one backslash off each `\|`, in a
// code span too.
function tableCellToMarkdown(content: MarkdownInline[]): string {
  return contentToOneLine(content).replaceAll("|", "\\|");
}

function alignmentRule(align: AlignH | undefined): string {
  switch (align) {
    case "left":
      return ":---";
    case "center":
      return ":---:";
    case "right":
      return "---:";
    case undefined:
      return "---";
  }
}

function contentToOneLine(content: MarkdownInline[]): string {
  return contentToSource(content).replaceAll("\n", LINE_BREAK_TAG);
}

// The emphasis is parsed back, because CommonMark misreads some of its changes,
// and each run in markers of its own is the fallback.
function contentToSource(content: MarkdownInline[]): string {
  const runs = contentToRuns(content);
  const emphasisRuns = runs.map((run): EmphasisRun => ({
    markers: markersOf(run.emphasis),
    body: runBody(run),
  }));
  const nested = linesToSource(nestedEmphasisString(emphasisRuns));
  return runs.every((run) => run.emphasis === undefined) ||
      parsesToRuns(nested, runs)
    ? nested
    : linesToSource(separateEmphasisString(emphasisRuns));
}

// What is drawn in one style, whatever inlines it was parsed into.
type InlineRun = {
  text: string;
  emphasis: InlineEmphasis;
  isCode: boolean;
  url: string | undefined;
};

function contentToRuns(content: MarkdownInline[]): InlineRun[] {
  const runs: InlineRun[] = [];
  for (const inline of content) {
    const run = inlineToRun(inline);
    const last = runs.at(-1);
    if (
      last !== undefined && last.emphasis === run.emphasis &&
      last.isCode === run.isCode && last.url === run.url
    ) {
      last.text += run.text;
    } else {
      runs.push(run);
    }
  }
  return runs;
}

function inlineToRun(inline: MarkdownInline): InlineRun {
  const plain = { emphasis: undefined, isCode: false, url: undefined };
  switch (inline.type) {
    case "break":
      return { ...plain, text: "\n" };
    case "text":
      return { ...plain, text: inline.text };
    case "bold":
    case "italic":
    case "bold-italic":
      return { ...plain, text: inline.text, emphasis: inline.type };
    case "code-inline":
      return {
        ...plain,
        text: inline.text,
        emphasis: inline.style,
        isCode: true,
      };
    case "link":
      return {
        text: inline.text,
        emphasis: inline.style,
        isCode: inline.code ?? false,
        url: inline.url,
      };
  }
}

function parsesToRuns(source: string, runs: InlineRun[]): boolean {
  const [block, ...rest] = parseMarkdown(source).blocks;
  return rest.length === 0 && block?.type === "paragraph" &&
    JSON.stringify(contentToRuns(block.content)) === JSON.stringify(runs);
}

// A line with nothing on it would end the paragraph, so the break beside it is a
// tag.
function linesToSource(written: string): string {
  const lines = written.split("\n").map(encodeEdgeWhitespace);
  return lines.reduce((source, line, i) =>
    source +
    (line === "" || lines[i - 1] === "" ? LINE_BREAK_TAG : "\n") + line
  );
}

function runBody(run: InlineRun): string {
  const text = run.isCode ? codeSpan(run.text) : escapeMarkdownText(run.text);
  return run.url === undefined
    ? text
    : `[${text}](${linkDestination(run.url)})`;
}

function inlineContentToPlainText(content: MarkdownInline[]): string {
  return content.map((c) => {
    if (c.type === "break") return "\n";
    return c.text;
  }).join("");
}
