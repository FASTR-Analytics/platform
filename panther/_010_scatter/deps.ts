// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { createArray, getValidNumberOrUndefined } from "../_000_utils/mod.ts";
export type { JsonArray } from "../_000_utils/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export { getDimensionMembers } from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  MemberSortConfig,
  RenderContext,
  Renderer,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export type { MergedScatterStyle } from "../_003_figure_style/mod.ts";
export {
  buildDataDimension,
  buildScatterLegendSeries,
  calculateChartValueAxisLimits,
  calculateMinSubChartHeight,
  calculateMinSubChartWidth,
  calculateSubChartOuterInsets,
  createEmptyChartValues,
  estimateMinSurroundsWidth,
  estimateMinYValueAxisWidth,
  estimateTierHeaderAndLabelGapWidth,
  getChartSizeConstraintsByMeasure,
  getColumnNamedTwiceIssues,
  getColumnNotInRowsIssues,
  getDimensionFields,
  getMemberIndex,
  getMemberIndices,
  getNamesColumnNotPlacedIssues,
  getNoRowsIssues,
  getNotANumberIssues,
  getReadFields,
  getReadRowsCheck,
  getReadRowsOrThrow,
  getRowColumns,
  getTwoRowsOneValueIssues,
  measureChart,
  measureChartWithAutofit,
  measureXValueAxisHeight,
  PANE_HEADER_SAMPLE_MAX_W,
  renderFigureBackground,
  renderFigurePrimitives,
  resolveDefaultLegend,
  resolveValueAxisSubChartHeight,
  SIZING_SAMPLE,
  trimReferenceLineLabels,
  trimSubChartTexts,
} from "../_007_figure_core/mod.ts";
export type {
  ChartComponentSizes,
  ChartProbeSizing,
  ChartValueAxisLimits,
  ChartValues,
  ContentStyleMemo,
  DataConfigField,
  DataConfigIssue,
  FigureInputsBase,
  MeasuredChartBase,
  PaneGrid,
  ReadRows,
  ReadRowsCheck,
  ReferenceLine,
  SimplifiedChartConfig,
  SubChartTextDataConfig,
  UnpivotConfig,
} from "../_007_figure_core/mod.ts";
