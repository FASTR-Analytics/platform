// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { firstLineOf } from "./_internal/source_positions.ts";
import { parseMarkdown, parseMarkdownWithSource } from "./parser.ts";
import type { ParsedMarkdownBlock } from "./types.ts";

export type MarkdownTableOrImage = {
  kind: "table" | "image";
  // Its 0-based source line.
  line: number;
};

// The first markdown block a markdown content item cannot draw, in a quote or
// an item at any depth: a table, or an image that is its paragraph's only
// content.
export function findUndrawableMarkdownBlock(
  markdown: string,
): MarkdownTableOrImage | undefined {
  return findUndrawableBlock(parseMarkdown(markdown).blocks);
}

export function findUndrawableBlock(
  blocks: ParsedMarkdownBlock[],
): MarkdownTableOrImage | undefined {
  for (const block of blocks) {
    const found = block.type === "table" || block.type === "image"
      // markdown-it gives every block its lines.
      ? { kind: block.type, line: block.line! }
      : findUndrawableBlock(heldBlocks(block));
    if (found) return found;
  }
  return undefined;
}

// The first table or image, an image inside a line too, which a markdown
// content item drops.
export function findMarkdownTableOrImage(
  markdown: string,
): MarkdownTableOrImage | undefined {
  const { tokens, positions } = parseMarkdownWithSource(markdown);
  for (const token of tokens) {
    if (token.type === "table_open") {
      return { kind: "table", line: token.map![0] };
    }
    const image = token.children?.find(({ type }) => type === "image");
    if (image) {
      const firstLine = firstLineOf(token, positions.read.split("\n"));
      const before = token.content.slice(0, positions.starts.get(image));
      return { kind: "image", line: firstLine + before.split("\n").length - 1 };
    }
  }
  return undefined;
}

// How many images a markdown has, those inside a line too.
export function countMarkdownImages(markdown: string): number {
  return parseMarkdownWithSource(markdown).tokens.flatMap(({ children }) =>
    children ?? []
  ).filter(({ type }) => type === "image").length;
}

function heldBlocks(block: ParsedMarkdownBlock): ParsedMarkdownBlock[] {
  switch (block.type) {
    case "blockquote":
      return block.blocks;
    case "list":
      return block.items.flatMap(({ blocks }) => blocks);
    default:
      return [];
  }
}
