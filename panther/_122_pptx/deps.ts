// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getExportDevicePxPerDu } from "../_000_sizing/mod.ts";
export { t3 } from "../_000_utils/mod.ts";
export { Color, getColor } from "../_001_color/mod.ts";
export type { LetterSpacing, TextInfoUnkeyed } from "../_001_font/mod.ts";
export { Padding, RectCoordsDims } from "../_001_geometry/mod.ts";
export type { AlignH, AlignV } from "../_001_geometry/mod.ts";
export type { MeasuredText, RenderContext } from "../_001_render_system/mod.ts";
export { buildCanvasRenderContext } from "../_002_canvas/mod.ts";
export type { CreateCanvas } from "../_002_canvas/mod.ts";
export {
  getBackgroundBaseColor,
  isPatternConfig,
} from "../_002_pattern/mod.ts";
export type {
  LogosPlacement,
  MergedCoverStyle,
  MergedFreeformStyle,
  MergedPageNumberStyle,
} from "../_005_page_style/mod.ts";
export { walkLayout } from "../_008_layouter/mod.ts";
export type { MeasuredLayoutNode } from "../_008_layouter/mod.ts";
export { measureLogos } from "../_009_logos/mod.ts";
export type { MeasuredLogos } from "../_009_logos/mod.ts";
export { FigureRenderer } from "../_011_figure_renderer/mod.ts";
export { getFigureAltText } from "../_012_figure_description/mod.ts";
export type { MeasuredImage } from "../_012_image_renderer/mod.ts";
export type {
  FormattedRunStyle,
  MeasuredFormattedText,
  MeasuredMarkdown,
  MeasuredMarkdownBlock,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownEmptyLine,
  MeasuredMarkdownList,
  MeasuredMarkdownListItem,
} from "../_105_markdown/mod.ts";
export { PageRenderer } from "../_121_page/mod.ts";
export type {
  MeasuredCoverPage,
  MeasuredFreeformPage,
  MeasuredPage,
  MeasuredPageContentItem,
  MeasuredSectionPage,
  PageContentItem,
  PageInputs,
  SlideExportSizeOptions,
} from "../_121_page/mod.ts";
export { default as PptxGenJS } from "pptxgenjs";
