// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { CustomMarkdownStyle, type RenderContext } from "../deps.ts";
import type {
  DrawableMarkdownBlock,
  MarkdownRendererInput,
  ParsedMarkdownBlock,
} from "../types.ts";
import { findUndrawableBlock } from "../find_undrawable.ts";
import { parseMarkdown } from "../parser.ts";
import {
  type MeasuredBlocks,
  measureMarkdownBlocks,
} from "./measure_blocks.ts";

export function measureMarkdown(
  rc: RenderContext,
  width: number,
  input: MarkdownRendererInput,
  fitScale: number,
): MeasuredBlocks {
  return measureMarkdownBlocks(
    rc,
    width,
    parseTextMarkdown(input.markdown),
    new CustomMarkdownStyle(input.style, fitScale).getMergedMarkdownStyle(),
  );
}

function parseTextMarkdown(markdown: string): DrawableMarkdownBlock[] {
  const { blocks } = parseMarkdown(markdown);
  assertDrawable(blocks);
  return blocks;
}

function assertDrawable(
  blocks: ParsedMarkdownBlock[],
): asserts blocks is DrawableMarkdownBlock[] {
  const undrawable = findUndrawableBlock(blocks);
  if (undrawable === undefined) return;
  const { kind, line } = undrawable;
  throw new Error(
    `MarkdownRenderer draws text only, got ${
      kind === "table" ? "a table" : "an image"
    } at line ${
      line + 1
    }: give each table and image its own page item, as groupMarkdownBlocksByContentType splits markdown`,
  );
}
