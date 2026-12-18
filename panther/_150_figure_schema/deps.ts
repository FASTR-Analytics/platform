// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type {
  FiscalYearRule,
  JsonArray,
  JsonArrayCell,
  JsonArrayRow,
  PeriodType,
} from "../_000_utils/mod.ts";
export type {
  ColorKeyOrString,
  ContinuousPaletteName,
} from "../_001_color/mod.ts";
export {
  ALL_CHART_VALUE_AXES,
  getDimensionMembers,
} from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  DimensionMember,
  DimensionMembership,
  MemberSortConfig,
  MemberSortFunc,
  PointType,
} from "../_001_render_system/mod.ts";
export type {
  CustomFigureStyleOptions,
  MapDataLabelMode,
  MapProjection,
  NColsOrAuto,
} from "../_003_figure_style/mod.ts";
export type {
  AnnotationRectStyle,
  ChartUncertaintyValues,
  ChartValueAxisLimits,
  ChartValueAxisLimitsEntry,
  ChartValueAxisPaneLimits,
  ChartValues,
  FigureAnnotation,
  FigureAutofitOptions,
  LegendEntry,
  LegendInput,
  ReferenceLineDataConfig,
  ScaleLegendConfig,
  SecondValueAxisDataConfig,
  SecondValueAxisDataTransformed,
  SubChartTextDataConfig,
  UncertaintyConfig,
  UnpivotConfig,
  ValueSort,
} from "../_007_figure_core/mod.ts";
export type {
  ChartOHData,
  ChartOHDataJson,
  ChartOHDataTransformed,
  ChartOHInputs,
  ChartOHJsonDataConfig,
} from "../_010_chartoh/mod.ts";
export type {
  ChartOVData,
  ChartOVDataJson,
  ChartOVDataTransformed,
  ChartOVInputs,
  ChartOVJsonDataConfig,
} from "../_010_chartov/mod.ts";
export { DiagramBuilder } from "../_010_diagram/mod.ts";
export type {
  DiagramCustomNode,
  DiagramData,
  DiagramInputs,
} from "../_010_diagram/mod.ts";
export type { MapData, MapInputs } from "../_010_maps/mod.ts";
export type {
  PieData,
  PieDataJson,
  PieDataTransformed,
  PieInputs,
  PieJsonDataConfig,
} from "../_010_pie/mod.ts";
export type {
  ScatterData,
  ScatterDataJson,
  ScatterDataTransformed,
  ScatterInputs,
  ScatterJsonDataConfig,
  ScatterReferenceLineDataConfig,
} from "../_010_scatter/mod.ts";
export type {
  ColGroup,
  ColGroupCol,
  RowGroup,
  RowGroupRow,
  TableColDataDimensions,
  TableData,
  TableDataJson,
  TableDataTransformed,
  TableInputs,
  TableJsonDataConfig,
  TableRowDataDimensions,
} from "../_010_table/mod.ts";
export type {
  TimeseriesData,
  TimeseriesDataJson,
  TimeseriesDataTransformed,
  TimeseriesInputs,
  TimeseriesJsonDataConfig,
} from "../_010_timeseries/mod.ts";
export type { FigureInputs } from "../_011_figure_renderer/mod.ts";
export { z } from "zod";
