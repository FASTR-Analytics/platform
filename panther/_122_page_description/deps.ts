// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type { KeyPaths, TranslatableString } from "../_000_utils/mod.ts";
export { isOverflow } from "../_001_geometry/mod.ts";
export type {
  CustomMarkdownStyleOptions,
  CustomPageStyleOptions,
} from "../_006_style/mod.ts";
export type {
  ContainerStyleOptions,
  LayoutNode,
  LayoutNodeId,
  LayoutOverflowCause,
} from "../_008_layouter/mod.ts";
export { FigureRenderer } from "../_011_figure_renderer/mod.ts";
export type { FigureInputs } from "../_011_figure_renderer/mod.ts";
export {
  describeFigure,
  excessOf,
  figurePartSentences,
  joinSentences,
  NEED,
  OTHER_AXIS_FITS,
  pageFigureBelowFloorSentences,
  ptOf,
  say,
} from "../_012_figure_description/mod.ts";
export type {
  Excess,
  FieldCoverage,
  FigureDescriptionOptions,
  Format,
  Words,
} from "../_012_figure_description/mod.ts";
export { ImageRenderer } from "../_012_image_renderer/mod.ts";
export { MarkdownRenderer } from "../_105_markdown/mod.ts";
export type {
  MarkdownRendererInput,
  MeasuredMarkdown,
} from "../_105_markdown/mod.ts";
export { isSpacerItem } from "../_121_page/mod.ts";
export type {
  MeasuredPage,
  PageContentItem,
  PageContentItemType,
  PageHeaderFooterPartId,
  PageImageInputs,
  PageInputs,
  PageInputsBase,
  PageOverflowCause,
  PageSpacerInputs,
  PageStackPartId,
} from "../_121_page/mod.ts";
