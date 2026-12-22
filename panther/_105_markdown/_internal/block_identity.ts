// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assertNever,
  MARKDOWN_BLOCK_ITEM_KEY,
  MARKDOWN_ORDINAL_ITEM_KEY,
  type MarkdownBlockPrimitive,
  withPaintedBounds,
} from "../deps.ts";
import type {
  DrawableMarkdownBlock,
  DrawableMarkdownListItem,
  MarkdownInline,
} from "../types.ts";

// A block as the fit search measures it, once for each scale it tries. What it
// stands for and what it paints are read from it once, at the scale the search
// chose.
export type UnidentifiedBlock =
  & Omit<MarkdownBlockPrimitive, "key" | "item" | "bounds">
  & { parsed: DrawableMarkdownBlock | DrawableMarkdownListItem };

// A block stands for its content and, second, its ordinal among the blocks of
// equal content, so a block put in or taken out leaves the others theirs.
export function identifyBlocks(
  blocks: UnidentifiedBlock[],
): MarkdownBlockPrimitive[] {
  const nByContent = new Map<string, number>();
  return blocks.map(({ parsed, ...block }, i) => {
    const contentKey = getContentKey(parsed, block.meta);
    const ordinal = nByContent.get(contentKey) ?? 0;
    nByContent.set(contentKey, ordinal + 1);
    return withPaintedBounds({
      ...block,
      key: `markdown-block-${i}`,
      item: {
        [MARKDOWN_BLOCK_ITEM_KEY]: contentKey,
        [MARKDOWN_ORDINAL_ITEM_KEY]: String(ordinal),
      },
    });
  });
}

type Content = string | number | boolean | null | Content[];

type InlineContent = [
  type: MarkdownInline["type"],
  text: string,
  url: string | null,
  style: string | null,
  code: boolean,
];

// The content is the parsed markdown's, not the measured runs', which cannot
// tell a hard break from a space, nor `# a **b**` from `# a b`, and change with
// the width and the scale. No list's number is in it, so an item put in at a
// list's head leaves the items below it their keys.
function getContentKey(
  parsed: UnidentifiedBlock["parsed"],
  meta: MarkdownBlockPrimitive["meta"],
): string {
  return JSON.stringify([
    meta.quoteDepth,
    meta.listItemDepth,
    ...(meta.blockType === "list-item"
      ? [meta.blockType, meta.listType, meta.level]
      : []),
    ...("type" in parsed ? blockContent(parsed) : itemContent(parsed)),
  ]);
}

// An item's block has the text of the paragraph it starts with. Where it starts
// with none, all it holds tells it from the others.
function itemContent({ blocks }: DrawableMarkdownListItem): Content[] {
  const first = blocks.at(0);
  return first?.type === "paragraph"
    ? blockContent(first)
    : blocks.map(blockContent);
}

function blockContent(block: DrawableMarkdownBlock): Content[] {
  switch (block.type) {
    case "paragraph":
      return [block.type, inlineContents(block.content)];
    case "heading":
      return [block.type, block.level, inlineContents(block.content)];
    case "list":
      return [
        block.type,
        block.listType,
        block.items.map((item) => item.blocks.map(blockContent)),
      ];
    case "blockquote":
      return [block.type, block.blocks.map(blockContent)];
    case "horizontal-rule":
      return [block.type];
    case "code-block":
      return [block.type, block.code];
    default:
      return assertNever(block);
  }
}

// Two inlines alike but for their text are drawn as one, so they are one here.
function inlineContents(inlines: MarkdownInline[]): InlineContent[] {
  const contents: InlineContent[] = [];
  for (const inline of inlines) {
    const content = inlineContent(inline);
    const last = contents.at(-1);
    if (last && canMerge(last, content)) {
      last[1] += content[1];
    } else {
      contents.push(content);
    }
  }
  return contents;
}

function inlineContent(inline: MarkdownInline): InlineContent {
  switch (inline.type) {
    case "text":
    case "bold":
    case "italic":
    case "bold-italic":
      return [inline.type, inline.text, null, null, false];
    case "code-inline":
      return [inline.type, inline.text, null, inline.style ?? null, false];
    case "link":
      return [
        inline.type,
        inline.text,
        inline.url,
        inline.style ?? null,
        inline.code ?? false,
      ];
    case "break":
      return [inline.type, "", null, null, false];
    default:
      return assertNever(inline);
  }
}

function canMerge(
  [type, , url, style, code]: InlineContent,
  [nextType, , nextUrl, nextStyle, nextCode]: InlineContent,
): boolean {
  return type !== "break" && type === nextType && url === nextUrl &&
    style === nextStyle && code === nextCode;
}
