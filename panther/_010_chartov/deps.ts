// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type { JsonArray } from "../_000_utils/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export {
  getDimensionMembers,
  measureWidestWord,
} from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  DimensionMembership,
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
export type { MergedChartOVStyle } from "../_003_figure_style/mod.ts";
export {
  buildCategoryAndValueLegendSeries,
  buildSecondValueAxisConfig,
  calculateMinSubChartHeight,
  calculateSubChartOuterInsets,
  categoryAxisExtent,
  estimateMinSurroundsWidth,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  getChartOVOrOHDataConfigIssues,
  getChartSizeConstraintsByMeasure,
  maxNVisible,
  maxProportionalPaneCategoryAxisExtent,
  measureChart,
  measureChartWithAutofit,
  PANE_HEADER_SAMPLE_MAX_W,
  referenceLinesOn,
  renderFigureBackground,
  renderFigurePrimitives,
  resolveDefaultLegend,
  resolveValueAxisSubChartHeight,
  SIZING_SAMPLE,
  transformChartOVOrOHJson,
} from "../_007_figure_core/mod.ts";
export type {
  ChartComponentSizes,
  ChartOVOrOHTransformSpec,
  ChartProbeSizing,
  ChartUncertaintyValues,
  ChartValueAxisLimits,
  ChartValues,
  ContentStyleMemo,
  DataConfigIssue,
  FigureInputsBase,
  LegendInput,
  MeasuredSurrounds,
  PaneGrid,
  PaneLayout,
  ReferenceLineDataConfig,
  SecondValueAxisDataConfig,
  SecondValueAxisDataTransformed,
  SimplifiedChartConfig,
  SubChartTextDataConfig,
  UncertaintyConfig,
  UnpivotConfig,
  ValueSort,
} from "../_007_figure_core/mod.ts";
