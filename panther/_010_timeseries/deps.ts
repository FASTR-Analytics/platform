// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  assert,
  getTimeFromPeriodId,
  isBlankValue,
} from "../_000_utils/mod.ts";
export type { JsonArray, JsonArrayRow, PeriodType } from "../_000_utils/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export { getDimensionMembers } from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  FigureFitReport,
  FigureOverflowCause,
  Measured,
  MemberSortConfig,
  Primitive,
  RenderContext,
  Renderer,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export type { MergedTimeseriesStyle } from "../_003_figure_style/mod.ts";
export {
  buildCategoryAndValueLegendSeries,
  buildDataDimension,
  buildSecondValueAxisConfig,
  calculateChartValueAxes,
  calculateMinSubChartHeight,
  calculateSubChartOuterInsets,
  calculateTimeseriesMinSubChartWidth,
  createEmptyChartValues,
  estimateMinSurroundsWidth,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  fillValues,
  getChartSizeConstraintsByMeasure,
  getEveryRowBlankIssues,
  getEverySeriesOnSecondValueAxisIssues,
  getFromNotAPeriodIssues,
  getNoRowsIssues,
  getNotAPeriodIssues,
  getReadRowsCheck,
  getReadRowsOrThrow,
  getRowColumns,
  getUncertaintyMemberId,
  getUncertaintyValues,
  getValuePropDataConfigIssues,
  isPeriodCell,
  isRowBasedUncertainty,
  measureChart,
  measureChartWithAutofit,
  PANE_HEADER_SAMPLE_MAX_W,
  referenceLinesOn,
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
  ChartUncertaintyValues,
  ChartValueAxisLimits,
  ChartValues,
  ContentStyleMemo,
  DataConfigField,
  DataConfigIssue,
  DataDimensions,
  FigureInputsBase,
  LegendInput,
  MeasuredSurrounds,
  PaneGrid,
  PaneLayout,
  ReadRows,
  ReadRowsCheck,
  ReferenceLineDataConfig,
  SecondValueAxisDataConfig,
  SecondValueAxisDataTransformed,
  SimplifiedChartConfig,
  SubChartTextDataConfig,
  UncertaintyConfig,
  UnpivotConfig,
} from "../_007_figure_core/mod.ts";
