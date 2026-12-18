// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getFrameWidthDu, getScreenCanvasBacking } from "../_000_sizing/mod.ts";
export type { SizingMode } from "../_000_sizing/mod.ts";
export { runWithDarkKeyColors } from "../_001_color/mod.ts";
export { getFontInfoId, loadFontsWithTimeout } from "../_001_font/mod.ts";
export type { FontInfo } from "../_001_font/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export type { Pt } from "../_001_geometry/mod.ts";
export {
  lerp,
  phaseProgress,
  resolveTransition,
  transitionTotalMs,
} from "../_001_motion/mod.ts";
export type { PhaseProgress, Transition } from "../_001_motion/mod.ts";
export type { PrimitiveItem } from "../_001_render_system/mod.ts";
export { CanvasRenderContext } from "../_002_canvas/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export { findElementAt, lowerScene } from "../_006_scene/mod.ts";
export type { SceneElement } from "../_006_scene/mod.ts";
export {
  getDividerSnaps,
  getNearestDividerSnap,
} from "../_008_layouter/mod.ts";
export type { DividerDragUpdate, DividerSnap } from "../_008_layouter/mod.ts";
export {
  isMeasuredDiagram,
  renderDiagramTransitionFrame,
} from "../_010_diagram/mod.ts";
export {
  FigureRenderer,
  measureFigureInFrame,
} from "../_011_figure_renderer/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export { resolveSequence } from "../_012_sequence/mod.ts";
export type { SequenceInputs } from "../_012_sequence/mod.ts";
export {
  buildHitRegions,
  findHitTarget,
  getFontsForPage,
  PageRenderer,
} from "../_121_page/mod.ts";
export type {
  MeasuredPage,
  PageHitTarget,
  PageHitTargetColDivider,
  PageHitTargetLayoutItem,
  PageInputs,
} from "../_121_page/mod.ts";
export {
  CANVAS_INHERITED_TEXT_RESET,
  createCanvasBrowser,
  getDevicePixelRatio,
  releaseCanvasGPUMemory,
  trackCanvas,
  untrackCanvas,
} from "../_301_util_funcs/mod.ts";
export { effectiveScheme } from "../_303_components/mod.ts";
