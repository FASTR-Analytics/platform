// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { DEFAULT_MIN_FONT_SIZE_DU } from "../_000_sizing/mod.ts";
export { assertNever, debugLog } from "../_000_utils/mod.ts";
export type { FontWeight, TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  affineRect,
  applyAffine,
  Coordinates,
  Dimensions,
  getAlignedX,
  isOverflow,
  Padding,
  RectCoordsDims,
} from "../_001_geometry/mod.ts";
export type { Affine, AlignH, PaddingOptions } from "../_001_geometry/mod.ts";
export {
  hitIdentity,
  LINK_ITEM_KEY,
  MARKDOWN_BLOCK_ITEM_KEY,
  MARKDOWN_ORDINAL_ITEM_KEY,
  MARKDOWN_TABLE_COLUMN_DIMENSION,
  MARKDOWN_TABLE_ROW_DIMENSION,
  markdownRunRcd,
  withPaintedBounds,
} from "../_001_render_system/mod.ts";
export type {
  Hittable,
  MarkdownBlockLine,
  MarkdownBlockPrimitive,
  MarkdownBlockRun,
  MarkdownBlockText,
  Measured,
  MeasuredText,
  PageTextPrimitive,
  RenderContext,
  Renderer,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export {
  CustomMarkdownStyle,
  getListLevelStyle,
} from "../_004_markdown_style/mod.ts";
export type {
  CustomMarkdownStyleOptions,
  MergedListLevel,
  MergedMarkdownStyle,
} from "../_004_markdown_style/mod.ts";
export { renderScene, walkPrimitives } from "../_006_scene/mod.ts";
export type { Scene } from "../_006_scene/mod.ts";
export { createItemNode } from "../_008_layouter/mod.ts";
export type { LayoutNode } from "../_008_layouter/mod.ts";
export { TableRenderer } from "../_010_table/mod.ts";
export type { TableDataTransformed, TableInputs } from "../_010_table/mod.ts";
export { FigureRenderer } from "../_011_figure_renderer/mod.ts";
export type { FigureInputs } from "../_011_figure_renderer/mod.ts";
export { ImageRenderer } from "../_012_image_renderer/mod.ts";
export type { ImageInputs } from "../_012_image_renderer/mod.ts";
export { default as MarkdownIt } from "markdown-it";
