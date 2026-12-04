// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  getExportDevicePxPerDu,
  REFERENCE_WIDTH_DU,
} from "../_000_sizing/mod.ts";
export { runWithDarkKeyColors } from "../_001_color/mod.ts";
export { getFontInfoId } from "../_001_font/mod.ts";
export type { FontInfo } from "../_001_font/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export {
  buildCanvasRenderContext,
  CanvasRenderContext,
} from "../_002_canvas/mod.ts";
export type { CreateCanvas, GfxCanvasImage } from "../_002_canvas/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export { CustomPageStyle } from "../_005_page_style/mod.ts";
export { CustomStyle } from "../_006_style/mod.ts";
export {
  FigureRenderer,
  measureFigureInFrame,
} from "../_011_figure_renderer/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export {
  computeSequenceTimeline,
  renderTransitionFrame,
  resolveSequence,
} from "../_012_sequence/mod.ts";
export type { SequenceInputs } from "../_012_sequence/mod.ts";
export { getFontsForPage, PageRenderer } from "../_121_page/mod.ts";
export type {
  MeasuredPage,
  PageInputs,
  SlideExportSizeOptions,
} from "../_121_page/mod.ts";
export {
  drawFigureAsToolImage,
  drawPageAsToolImage,
} from "../_123_tool_image/mod.ts";
export type {
  DrawnToolImage,
  FigureFrame,
  PageFrame,
  ToolImageSurface,
} from "../_123_tool_image/mod.ts";
export { validateFilePath } from "../_230_file_utils/mod.ts";
export { getWoffFontAbsoluteFilePath } from "../_231_font_paths/mod.ts";
export { Canvas, createCanvas, Fonts, Image } from "@gfx/canvas";
