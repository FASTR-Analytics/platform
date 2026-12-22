// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomMarkdownStyle,
  type RectCoordsDims,
  type RenderContext,
} from "../deps.ts";
import type {
  DrawableMarkdownBlock,
  MarkdownRendererInput,
  MeasuredMarkdown,
  ParsedMarkdownBlock,
} from "../types.ts";
import { findUndrawableBlock } from "../find_undrawable.ts";
import { parseMarkdown } from "../parser.ts";
import { measureMarkdownBlocks } from "./measure_blocks.ts";

export function measureMarkdown(
  rc: RenderContext,
  bounds: RectCoordsDims,
  input: MarkdownRendererInput,
  fitScale?: number,
  _debug = false,
): Omit<MeasuredMarkdown, "overflow" | "overflowCauses"> {
  const blocks = parseTextMarkdown(input.markdown);
  const styleInstance = new CustomMarkdownStyle(input.style, fitScale);
  const style = styleInstance.getMergedMarkdownStyle();
  const result = measureMarkdownBlocks(
    rc,
    bounds,
    blocks,
    style,
    style.alignH,
    _debug,
  );
  return {
    inputs: input,
    bounds: result.bounds,
    blocks: result.blocks,
  };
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
