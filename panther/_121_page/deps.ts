// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { assertNever } from "../_000_utils/mod.ts";
export type { ColorKeyOrString } from "../_001_color/mod.ts";
export { deduplicateFonts } from "../_001_font/mod.ts";
export type { FontInfo, TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  affineRect,
  applyAffine,
  Coordinates,
  getAlignedX,
  getAlignedY,
  isOverflow,
  Padding,
  RectCoordsDims,
} from "../_001_geometry/mod.ts";
export type { Affine, AlignH, AlignV } from "../_001_geometry/mod.ts";
export {
  isPageTextId,
  LAYOUT_NODE_ITEM_KEY,
  measureWidestWord,
  PAGE_ITEM_KEY,
  withPaintedBounds,
} from "../_001_render_system/mod.ts";
export type {
  AnnotationRectPrimitive,
  ContentItemBackgroundPrimitive,
  FigureOverflowCause,
  Hittable,
  LayoutGap,
  LayoutGapColDivider,
  LineStyle,
  Measured,
  MeasuredText,
  PageBackgroundPrimitive,
  PageBackgroundStyle,
  PageImagePrimitive,
  PageLinePrimitive,
  PageNumberPrimitive,
  PageTextId,
  PageTextPrimitive,
  PathSegment,
  RenderContext,
} from "../_001_render_system/mod.ts";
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
} from "../_005_page_style/mod.ts";
export {
  isSameItemTarget,
  isSubScene,
  prefixKeys,
  renderScene,
} from "../_006_scene/mod.ts";
export type {
  ItemTarget,
  PlacedScene,
  Scene,
  SceneElement,
  SubScene,
} from "../_006_scene/mod.ts";
export { withFontFloor } from "../_007_figure_core/mod.ts";
export {
  applyDividerDragUpdate,
  createCachedMeasurer,
  createColsNode,
  createItemNode,
  createRowsNode,
  findById,
  generateCandidates,
  measureLayout,
  pickBestLayout,
  scoreLayouts,
  swapNodeData,
  updateNodeData,
  walkLayout,
} from "../_008_layouter/mod.ts";
export type {
  DividerDragUpdate,
  ItemLayoutNode,
  ItemSizeMeasurer,
  LayoutItemSwapUpdate,
  LayoutNode,
  LayoutNodeId,
  LayoutOverflowCause,
  LayoutStyleConfig,
  MeasuredColsLayoutNode,
  MeasuredItemLayoutNode,
  MeasuredLayoutNode,
  OptimizerConfig,
  ScoredLayout,
  SizeConstraints,
} from "../_008_layouter/mod.ts";
export { measureLogos } from "../_009_logos/mod.ts";
export type { MeasuredLogos } from "../_009_logos/mod.ts";
export {
  FigureRenderer,
  getFontsForFigure,
} from "../_011_figure_renderer/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export { ImageRenderer } from "../_012_image_renderer/mod.ts";
export type { ImageInputs, MeasuredImage } from "../_012_image_renderer/mod.ts";
export {
  MarkdownRenderer,
  measureMarkdownTextGeometry,
  measurePlainTextGeometry,
} from "../_105_markdown/mod.ts";
export type {
  MarkdownRendererInput,
  MeasuredMarkdown,
  TextGeometry,
} from "../_105_markdown/mod.ts";
