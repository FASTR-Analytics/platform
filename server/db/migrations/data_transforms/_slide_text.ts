import {
  type MarkdownInline,
  type ParsedMarkdownBlock,
  type ParsedMarkdownListItem,
  parseMarkdown,
} from "@timroberton/panther";

// Slide text was drawn with a zero-width space in each line that holds a list
// marker and nothing after it, so each was an empty item, and a line of text
// under one was drawn in it, under its empty line. CommonMark reads such a line
// under a line of text as part of that text or as its underline, which makes it
// a heading, and reads an item that a blank line parts from the empty item it
// is nested in as code. It has no source for an item with text under an empty
// line.
const PLACEHOLDER = "\u200B";

// A line's quote and list markers, the space after them, and any more spaces.
const EMPTY_ITEM_LINE =
  /^((?:[ \t]*>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t])([ \t]*)$/;

const QUOTE_MARKERS = /^(?:[ \t]*>[ \t]?)*/;

const QUOTE_MARKERS_AND_INDENT = /^(?:[ \t]*>[ \t]?)*[ \t]*/;

// A blank line that is added has no drawn line.
type Line = { text: string; drawnLine?: number };

type Drawn = {
  kind: "quote" | "item" | "block";
  // A quote's marker, an item's and whether it starts its list, or the block.
  content: string;
  // The markers of the quotes and the items that hold it.
  holders: string[];
  line: number;
  // The line of the empty item that text was drawn in, and now stands after.
  afterItemLine?: number;
};

/** A slide text with each empty item it was drawn with written as CommonMark
 *  reads one: under a blank line where a line of text is above it, with no
 *  blank line before an item nested in it, and with the text that was drawn
 *  under its empty line after it, in what holds the item. The text as it was
 *  where every item is read where it was drawn, or where that does not give
 *  what was drawn. */
export function transformSlideText(markdown: string): string {
  const texts = markdown.split("\n");
  const drawn = readAsDrawn(
    texts,
    texts.flatMap((text, i) => EMPTY_ITEM_LINE.test(text) ? [i] : []),
  );
  const items = drawn.filter(({ kind }) => kind === "item");
  const lines = texts.map((text, drawnLine) => ({ text, drawnLine }));
  return firstOutOfPlace(lines, items) === undefined
    ? markdown
    : writeAsDrawn(withTextAfterItems(lines, drawn), drawn) ?? markdown;
}

// Text that starts where an item's marker does is not in the item, and is in
// what holds it.
function withTextAfterItems(lines: Line[], drawn: Drawn[]): Line[] {
  return drawn.reduce((moved, { line, afterItemLine }) => {
    if (afterItemLine === undefined) return moved;
    const [start] = QUOTE_MARKERS_AND_INDENT.exec(lines[afterItemLine].text)!;
    const text = lines[line].text.replace(QUOTE_MARKERS_AND_INDENT, start);
    return moved.with(line, { text, drawnLine: line });
  }, lines);
}

// Adds a blank line above the first thing that is out of its place, or takes
// out those that are there, until nothing is.
function writeAsDrawn(lines: Line[], drawn: Drawn[]): string | undefined {
  const first = firstOutOfPlace(lines, drawn);
  if (first === undefined) {
    const read = readLines(lines);
    return read.length === drawn.length &&
        read.every(({ content }, i) => content === drawn[i].content)
      ? sourceOf(lines)
      : undefined;
  }
  const at = lines.findIndex(({ drawnLine }) => drawnLine === first.line);
  const above = lines.findLastIndex(({ text }, i) => i < at && !isBlank(text));
  const edited = above + 1 < at
    ? lines.toSpliced(above + 1, at - above - 1)
    : lines.toSpliced(at, 0, {
      text: QUOTE_MARKERS.exec(lines[at].text)![0].trimEnd(),
    });
  const next = firstOutOfPlace(edited, drawn);
  return next === undefined || drawn.indexOf(next) > drawn.indexOf(first)
    ? writeAsDrawn(edited, drawn)
    : undefined;
}

function firstOutOfPlace(lines: Line[], drawn: Drawn[]): Drawn | undefined {
  const read = readLines(lines);
  return drawn.find(({ kind, holders, line }) =>
    !read.some((r) =>
      r.kind === kind && r.holders.join() === holders.join() &&
      lines[r.line].drawnLine === line
    )
  );
}

function readLines(lines: Line[]): Drawn[] {
  return drawnOf(parseMarkdown(sourceOf(lines)).blocks, []);
}

function sourceOf(lines: Line[]): string {
  return lines.map(({ text }) => text).join("\n");
}

function isBlank(text: string): boolean {
  return text.replace(QUOTE_MARKERS, "").trim() === "";
}

// What was drawn. A line that code holds is no item, and its placeholder can
// change what the lines after it are, so the text is read again without it.
function readAsDrawn(texts: string[], emptyItems: number[]): Drawn[] {
  const { blocks } = parseMarkdown(
    texts.map((text, i) =>
      emptyItems.includes(i)
        ? text.replace(EMPTY_ITEM_LINE, `$1${PLACEHOLDER}$2`)
        : text
    ).join("\n"),
  );
  const drawn = drawnOf(blocks, []);
  const kept = emptyItems.filter((i) =>
    drawn.some(({ kind, line }) => kind === "item" && line === i)
  );
  return kept.length === emptyItems.length ? drawn : readAsDrawn(texts, kept);
}

// Each quote, item and other block, in the order they are drawn.
function drawnOf(blocks: ParsedMarkdownBlock[], holders: string[]): Drawn[] {
  return blocks.flatMap(({ line, ...block }): Drawn[] => {
    switch (block.type) {
      case "blockquote":
        return [
          { kind: "quote", content: ">", holders, line: line! },
          ...drawnOf(block.blocks, [...holders, ">"]),
        ];
      case "list": {
        const markers = block.items.map((_, i) =>
          block.listType === "bullet" ? "-" : `${block.start + i}.`
        );
        const inItems = block.items.map((item, i) =>
          drawnInItem(item, markers[i], holders)
        );
        return block.items.flatMap(({ line }, i) => {
          const startsList = i === 0 ||
            inItems[i - 1][0]?.afterItemLine !== undefined;
          return [
            {
              kind: "item",
              content: startsList ? `first ${markers[i]}` : markers[i],
              holders,
              line: line!,
            },
            ...inItems[i],
          ];
        });
      }
      default:
        return [{
          kind: "block",
          content: JSON.stringify(block),
          holders,
          line: line!,
        }];
    }
  });
}

function drawnInItem(
  { blocks, line }: ParsedMarkdownListItem,
  marker: string,
  holders: string[],
): Drawn[] {
  const inItem = [...holders, marker];
  const [first, ...rest] = blocks;
  if (first?.type !== "paragraph" || !startsWithEmptyLine(first.content)) {
    return drawnOf(blocks, inItem);
  }
  const content = first.content.slice(2);
  const under = content.length === 0
    ? rest
    : [{ ...first, content, line: line! + 1 }, ...rest];
  if (under[0]?.type !== "paragraph") return drawnOf(under, inItem);
  return under.flatMap((block) =>
    block.type === "paragraph"
      ? drawnOf([block], holders).map((text) => ({
        ...text,
        afterItemLine: line,
      }))
      : drawnOf([block], inItem)
  );
}

function startsWithEmptyLine([first, second]: MarkdownInline[]): boolean {
  return first?.type === "text" && first.text === PLACEHOLDER &&
    (second === undefined || second.type === "break");
}
