import {
  type ParsedMarkdownBlock,
  type ParsedMarkdownListItem,
  parseMarkdown,
} from "@timroberton/panther";

// Slide text was drawn with a zero-width space in each line that holds a list
// marker and nothing after it, so each was an empty item. CommonMark reads
// such a line under a line of text as part of that text or as its underline,
// which makes it a heading, and reads an item that a blank line parts from the
// empty item it is nested in as code.
const PLACEHOLDER = "\u200B";

// A line's quote and list markers, the space after them, and any more spaces.
const EMPTY_ITEM_LINE =
  /^((?:[ \t]*>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t])([ \t]*)$/;

const QUOTE_MARKERS = /^(?:[ \t]*>[ \t]?)*/;

/** A slide text with each empty item it was drawn with written as CommonMark
 *  reads one: under a blank line where a line of text is above it, and with no
 *  blank line before an item nested in it. The text as it was where that does
 *  not give what was drawn. */
export function transformSlideText(markdown: string): string {
  const lines = markdown.split("\n");
  const drawn = readAsDrawn(
    lines,
    lines.flatMap((line, i) => EMPTY_ITEM_LINE.test(line) ? [i] : []),
  );
  if (drawn.emptyItems.length === 0) return markdown;
  const readItems = itemLinesOf(parseMarkdown(markdown).blocks);
  const partingLines = itemsOf(drawn.blocks).flatMap(({ line, blocks }) =>
    drawn.emptyItems.includes(line!) && blocks[0]?.type === "list"
      ? lineRange(line! + 1, blocks[0].line!)
      : []
  );
  const written = lines.flatMap((line, i) => {
    if (partingLines.includes(i)) return [];
    const isTakenAsText = drawn.emptyItems.includes(i) &&
      !readItems.includes(i) && i > 0 && !isBlank(lines[i - 1]) &&
      !drawn.emptyItems.includes(i - 1);
    return isTakenAsText
      ? [QUOTE_MARKERS.exec(line)![0].trimEnd(), line]
      : [line];
  }).join("\n");
  return drawnShape(parseMarkdown(written).blocks) === drawnShape(drawn.blocks)
    ? written
    : markdown;
}

// The blocks that were drawn, with nothing in each empty item, and the lines of
// those items. A line that code holds is no item, and its placeholder can
// change what the lines after it are, so the text is read again without it.
function readAsDrawn(
  lines: string[],
  emptyItems: number[],
): { blocks: ParsedMarkdownBlock[]; emptyItems: number[] } {
  const { blocks } = parseMarkdown(
    lines.map((line, i) =>
      emptyItems.includes(i)
        ? line.replace(EMPTY_ITEM_LINE, `$1${PLACEHOLDER}$2`)
        : line
    ).join("\n"),
  );
  const items = itemLinesOf(blocks);
  const kept = emptyItems.filter((line) => items.includes(line));
  return kept.length === emptyItems.length
    ? { blocks: withoutPlaceholders(blocks), emptyItems }
    : readAsDrawn(lines, kept);
}

function withoutPlaceholders(
  blocks: ParsedMarkdownBlock[],
): ParsedMarkdownBlock[] {
  return blocks.flatMap((block): ParsedMarkdownBlock[] => {
    switch (block.type) {
      case "paragraph": {
        const [first, ...rest] = block.content;
        return rest.length === 0 && first?.type === "text" &&
            first.text === PLACEHOLDER
          ? []
          : [block];
      }
      case "blockquote":
        return [{ ...block, blocks: withoutPlaceholders(block.blocks) }];
      case "list":
        return [{
          ...block,
          items: block.items.map((item) => ({
            ...item,
            blocks: withoutPlaceholders(item.blocks),
          })),
        }];
      default:
        return [block];
    }
  });
}

function itemsOf(blocks: ParsedMarkdownBlock[]): ParsedMarkdownListItem[] {
  return blocks.flatMap((block) => {
    switch (block.type) {
      case "blockquote":
        return itemsOf(block.blocks);
      case "list":
        return block.items.flatMap((item) => [item, ...itemsOf(item.blocks)]);
      default:
        return [];
    }
  });
}

function itemLinesOf(blocks: ParsedMarkdownBlock[]): number[] {
  return itemsOf(blocks).map(({ line }) => line!);
}

function lineRange(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, i) => from + i);
}

function isBlank(line: string): boolean {
  return line.replace(QUOTE_MARKERS, "").trim() === "";
}

// Where a block's line is in the source is no part of what it draws.
function drawnShape(blocks: ParsedMarkdownBlock[]): string {
  return JSON.stringify(
    blocks,
    (key, value) => key === "line" ? undefined : value,
  );
}
