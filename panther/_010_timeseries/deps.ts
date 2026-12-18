// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  assert,
  assertFiscalValuesAllowed,
  getTimeFromPeriodId,
  isBlankValue,
  isFiscalYearStartMonth,
} from "../_000_utils/mod.ts";
export type {
  CalendarType,
  FiscalYearRule,
  JsonArray,
  JsonArrayRow,
  PeriodType,
} from "../_000_utils/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export { getDimensionMembers } from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  MemberSortConfig,
  RenderContext,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export type { MergedTimeseriesStyle } from "../_003_figure_style/mod.ts";
export {
  buildCategoryAndValueLegendSeries,
  buildDataDimension,
  buildSecondValueAxisConfig,
  buildValuesAndUncertaintyValues,
  calculateChartValueAxes,
  calculateMinSubChartHeight,
  calculateSubChartOuterInsets,
  calculateTimeseriesMinSubChartWidth,
  defineFigureRenderer,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinXPeriodAxisHeight,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  estimateXPeriodAxisTickLabelHeight,
  getChartSizeConstraintsByMeasure,
  getEveryRowBlankIssues,
  getEverySeriesOnSecondValueAxisIssues,
  getFromNotAPeriodIssues,
  getNoRowsIssues,
  getNotAPeriodIssues,
  getReadRowsCheck,
  getReadRowsOrThrow,
  getRowColumns,
  getValuePropDataConfigIssues,
  isPeriodCell,
  isPointEstimateRow,
  measureChart,
  measureChartWithAutofit,
  paneAxisSides,
  periodAxisTickPlacement,
  referenceLinesOn,
  resolveChartStyleAndData,
  resolveDefaultLegend,
  resolveValueAxisSubChartHeight,
  tierHeadersStandAbove,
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
  MeasuredChartBase,
  PaneGrid,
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
