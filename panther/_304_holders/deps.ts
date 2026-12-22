// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getFrameWidthDu, getScreenCanvasBacking } from "../_000_sizing/mod.ts";
export type { SizingMode } from "../_000_sizing/mod.ts";
export { assertNever, t3 } from "../_000_utils/mod.ts";
export { contrastColor, runWithDarkKeyColors } from "../_001_color/mod.ts";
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
export { computeItemKey } from "../_001_render_system/mod.ts";
export type { LayoutGapColDivider } from "../_001_render_system/mod.ts";
export { CanvasRenderContext } from "../_002_canvas/mod.ts";
export {
  buildHitIndex,
  getHitTarget,
  getHitTargets,
  hitTest,
  isSameItemTarget,
} from "../_006_scene/mod.ts";
export type {
  Hit,
  HitIndex,
  HitTarget,
  ItemTarget,
  Scene,
} from "../_006_scene/mod.ts";
export {
  getDividerSnaps,
  getNearestDividerSnap,
} from "../_008_layouter/mod.ts";
export {
  isMeasuredDiagram,
  renderDiagramTransitionFrame,
} from "../_010_diagram/mod.ts";
export {
  FigureRenderer,
  getFontsForFigure,
  measureFigureInFrame,
} from "../_011_figure_renderer/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export { resolveSequence } from "../_012_sequence/mod.ts";
export type { SequenceInputs } from "../_012_sequence/mod.ts";
export {
  caretAt,
  deleteMarkdownBackward,
  deleteMarkdownForward,
  indentMarkdownList,
  insertMarkdownLineBreak,
  insertMarkdownText,
  lineEdgeOffset,
  mapMarkdownSource,
  markdownLineMarks,
  markdownSelectedText,
  markdownSelectionHasStyle,
  markdownWordAt,
  offsetAt,
  selectionRects,
  setMarkdownHeadingLevel,
  stepOffset,
  toggleMarkdownList,
  toggleMarkdownQuote,
  toggleMarkdownStyle,
  verticalOffset,
} from "../_105_markdown/mod.ts";
export type {
  CaretBox,
  MarkdownEdit,
  MarkdownLineMarks,
  MarkdownSelection,
  MarkdownSourceMap,
  MarkdownTypingStyle,
  TextGeometry,
} from "../_105_markdown/mod.ts";
export {
  applyPageEdit,
  contentItemTarget,
  getContentItemId,
  getFontsForPage,
  getTargetText,
  measureTargetTextGeometry,
  PageRenderer,
} from "../_121_page/mod.ts";
export type { MeasuredPage, PageEdit, PageInputs } from "../_121_page/mod.ts";
export {
  CANVAS_INHERITED_TEXT_RESET,
  createCanvasBrowser,
  getDevicePixelRatio,
  releaseCanvasGPUMemory,
  trackCanvas,
  untrackCanvas,
} from "../_301_util_funcs/mod.ts";
export { effectiveScheme } from "../_303_components/mod.ts";
export { history, historyKeymap } from "@codemirror/commands";
export { EditorSelection, findClusterBreak, Prec } from "@codemirror/state";
export type {
  ChangeDesc,
  EditorState,
  Extension,
  Transaction,
  TransactionSpec,
} from "@codemirror/state";
export { EditorView, keymap } from "@codemirror/view";
export type { KeyBinding, ViewUpdate } from "@codemirror/view";
