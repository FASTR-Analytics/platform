// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  formatFiscalYear,
  getIntlLocale,
  getPeriodIdFromTime,
  resolveTS,
} from "../_000_utils/mod.ts";
export type {
  FiscalYearRule,
  KeyPaths,
  Language,
  PeriodType,
  TranslatableString,
} from "../_000_utils/mod.ts";
export type { TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  ALL_CHART_VALUE_AXES,
  getDimensionMembers,
  toDimensionMember,
} from "../_001_render_system/mod.ts";
export type {
  ChartSeriesInfo,
  ChartValueAxis,
  ChartValueInfo,
  DataDimension,
  DimensionMember,
  FigureOverflowCause,
  Primitive,
  PrimitiveItem,
  PrimitivePart,
  ScatterPointInfo,
} from "../_001_render_system/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export type {
  CustomFigureStyleOptions,
  LabelCollisionConfig,
  MergedContentStyle,
  TickLabelFormatterOption,
} from "../_003_figure_style/mod.ts";
export { isSubScene, walkScene } from "../_006_scene/mod.ts";
export {
  getSubChartMembers,
  getValueAxisOfSeries,
  isAutoScaleLegendConfig,
  namesSubChart,
  resolveAutoScaleLegend,
} from "../_007_figure_core/mod.ts";
export type {
  ChartUncertaintyValues,
  ChartValueAxisLimits,
  ChartValues,
  FigureInputsBase,
  ReferenceLineDataConfig,
  SecondValueAxisDataTransformed,
  SubChartMembers,
  SubChartTextDataConfig,
  ValueRange,
} from "../_007_figure_core/mod.ts";
export { getChartOHDataTransformed } from "../_010_chartoh/mod.ts";
export type {
  ChartOHDataTransformed,
  ChartOHInputs,
} from "../_010_chartoh/mod.ts";
export { getChartOVDataTransformed } from "../_010_chartov/mod.ts";
export type {
  ChartOVDataTransformed,
  ChartOVInputs,
} from "../_010_chartov/mod.ts";
export { nodeColumns } from "../_010_diagram/mod.ts";
export type { DiagramData, DiagramGroup } from "../_010_diagram/mod.ts";
export {
  buildMapAreaInfo,
  getFeatureMatchKey,
  getMapDataTransformed,
} from "../_010_maps/mod.ts";
export type { MapDataTransformed, MapInputs } from "../_010_maps/mod.ts";
export {
  buildPieSliceInfo,
  getPieDataTransformed,
  OTHER_SERIES_ID,
  resolvePieTotal,
} from "../_010_pie/mod.ts";
export type { PieDataTransformed, PieInputs } from "../_010_pie/mod.ts";
export { getScatterDataTransformed } from "../_010_scatter/mod.ts";
export type {
  ScatterDataTransformed,
  ScatterInputs,
} from "../_010_scatter/mod.ts";
export {
  buildColGroupMembersByColIndex,
  buildExcludedRowIndices,
  buildRowMemberLookups,
  buildTableCellInfo,
  computeColumnMinMax,
  NO_VALUE_CELL_TEXT,
  resolveTableCellText,
  resolveTableHeaders,
  tableColGroups,
  tableRowGroups,
} from "../_010_table/mod.ts";
export type {
  LaidOutColGroup,
  LaidOutRowGroup,
  TableDataTransformed,
  TableInputs,
} from "../_010_table/mod.ts";
export { getTimeseriesDataTransformed } from "../_010_timeseries/mod.ts";
export type {
  TimeseriesDataTransformed,
  TimeseriesInputs,
} from "../_010_timeseries/mod.ts";
export type {
  DiagramInputs,
  FigureInputs,
  FigureType,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
