// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getExportDevicePxPerDu } from "../_000_sizing/mod.ts";
export { assertNever, t3 } from "../_000_utils/mod.ts";
export { Color, getColor } from "../_001_color/mod.ts";
export type { LetterSpacing, TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  affineRect,
  applyAffine,
  getAlignedX,
  getAlignedY,
  RectCoordsDims,
} from "../_001_geometry/mod.ts";
export type { Affine, AlignH, AlignV, Pt } from "../_001_geometry/mod.ts";
export {
  LAYOUT_NODE_ITEM_KEY,
  markdownRunRcd,
  pathExtent,
} from "../_001_render_system/mod.ts";
export type {
  LineStyle,
  MarkdownBlockPrimitive,
  MarkdownBlockText,
  PageNumberPrimitive,
  PageTextPrimitive,
  PathSegment,
  Primitive,
  RectStyle,
  RenderContext,
} from "../_001_render_system/mod.ts";
export { buildCanvasRenderContext } from "../_002_canvas/mod.ts";
export type { CreateCanvas } from "../_002_canvas/mod.ts";
export { getBackgroundBaseColor } from "../_002_pattern/mod.ts";
export { isSubScene, renderScene } from "../_006_scene/mod.ts";
export type { SceneElement, SubScene } from "../_006_scene/mod.ts";
export { getFigureAltText } from "../_012_figure_description/mod.ts";
export type { MeasuredMarkdown } from "../_105_markdown/mod.ts";
export { PageRenderer } from "../_121_page/mod.ts";
export type {
  MeasuredPage,
  MeasuredPageContentItem,
  PageInputs,
  SlideExportSizeOptions,
} from "../_121_page/mod.ts";
export { default as PptxGenJS } from "pptxgenjs";
