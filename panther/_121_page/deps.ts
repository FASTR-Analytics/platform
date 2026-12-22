// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getColor } from "../_001_color/mod.ts";
export type { ColorKeyOrString } from "../_001_color/mod.ts";
export { deduplicateFonts } from "../_001_font/mod.ts";
export type { FontInfo, TextInfoUnkeyed } from "../_001_font/mod.ts";
export { isOverflow, Padding, RectCoordsDims } from "../_001_geometry/mod.ts";
export type { AlignH, AlignV } from "../_001_geometry/mod.ts";
export { measureWidestWord } from "../_001_render_system/mod.ts";
export type {
  FigureOverflowCause,
  LineStyle,
  Measured,
  MeasuredText,
  PathSegment,
  RenderContext,
} from "../_001_render_system/mod.ts";
export { isPatternConfig, renderPattern } from "../_002_pattern/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export { CustomMarkdownStyle } from "../_004_markdown_style/mod.ts";
export { CustomPageStyle } from "../_005_page_style/mod.ts";
export type {
  CustomPageStyleOptions,
  LogosPlacement,
  LogosSizing,
  MergedCoverStyle,
  MergedFreeformStyle,
  MergedPageNumberStyle,
  MergedSectionStyle,
  MergedSplitConfig,
  PageBackgroundStyle,
} from "../_005_page_style/mod.ts";
export { withFontFloor } from "../_007_figure_core/mod.ts";
export {
  createCachedMeasurer,
  createColsNode,
  createItemNode,
  createRowsNode,
  generateCandidates,
  measureLayout,
  pickBestLayout,
  renderContainerStyle,
  scoreLayouts,
  walkLayout,
} from "../_008_layouter/mod.ts";
export type {
  ItemLayoutNode,
  ItemSizeMeasurer,
  LayoutGap,
  LayoutNode,
  LayoutNodeId,
  LayoutOverflowCause,
  LayoutStyleConfig,
  MeasuredItemLayoutNode,
  MeasuredLayoutNode,
  OptimizerConfig,
  ScoredLayout,
  SizeConstraints,
} from "../_008_layouter/mod.ts";
export { measureLogos } from "../_009_logos/mod.ts";
export type { MeasuredLogos } from "../_009_logos/mod.ts";
export { FigureRenderer } from "../_011_figure_renderer/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export { ImageRenderer } from "../_012_image_renderer/mod.ts";
export type { ImageInputs, MeasuredImage } from "../_012_image_renderer/mod.ts";
export { MarkdownRenderer } from "../_105_markdown/mod.ts";
export type {
  MarkdownRendererInput,
  MeasuredMarkdown,
} from "../_105_markdown/mod.ts";
