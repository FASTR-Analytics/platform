// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type { JsonArray } from "../_000_utils/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export { getDimensionMembers } from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  DimensionMembership,
  MemberSortConfig,
  RenderContext,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export type { MergedChartOHStyle } from "../_003_figure_style/mod.ts";
export {
  buildCategoryAndValueLegendSeries,
  buildSecondValueAxisConfig,
  calculateMinSubChartWidth,
  calculateSubChartOuterInsets,
  categoryAxisMarking,
  categoryAxisMarkingOf,
  categoryAxisSubChartExtentAt,
  countProportionalSlots,
  defineFigureRenderer,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinYTextAxisWidth,
  estimateTierHeaderAndLabelGapWidth,
  getChartOVOrOHDataConfigIssues,
  getChartSizeConstraintsByMeasure,
  maxNVisible,
  maxProportionalPaneCategoryAxisExtent,
  measureChart,
  measureChartWithAutofit,
  measureXValueAxisHeight,
  paneAxisSides,
  paneCategoryAxisExtent,
  referenceLinesOn,
  resolveChartStyleAndData,
  resolveDefaultLegend,
  sampleSeriesInfos,
  tierHeadersStandAbove,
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
  MeasuredChartLayout,
  MeasuredFigureBase,
  PaneGrid,
  PaneLayout,
  ReferenceLineDataConfig,
  ResolveFloorExtent,
  ResolveTargetExtent,
  SecondValueAxisDataConfig,
  SecondValueAxisDataTransformed,
  SimplifiedChartConfig,
  SubChartTextDataConfig,
  UncertaintyConfig,
  UnpivotConfig,
  ValueSort,
} from "../_007_figure_core/mod.ts";
