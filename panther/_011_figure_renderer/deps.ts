// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { REFERENCE_WIDTH_DU } from "../_000_sizing/mod.ts";
export { deduplicateFonts } from "../_001_font/mod.ts";
export type { FontInfo } from "../_001_font/mod.ts";
export { RectCoordsDims } from "../_001_geometry/mod.ts";
export { figureOverflow } from "../_001_render_system/mod.ts";
export type {
  FigureOverflowCause,
  RenderContext,
  Renderer,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export { CanvasRenderContext } from "../_002_canvas/mod.ts";
export { CustomFigureStyle } from "../_003_figure_style/mod.ts";
export { isSubScene, walkPrimitives } from "../_006_scene/mod.ts";
export type { Scene, SceneElement, SubScene } from "../_006_scene/mod.ts";
export { renderFigure, withFontFloor } from "../_007_figure_core/mod.ts";
export type {
  DataConfigIssue,
  MeasuredFigureBase,
} from "../_007_figure_core/mod.ts";
export {
  ChartOHRenderer,
  getChartOHDataConfigIssues,
  isChartOHDataJson,
} from "../_010_chartoh/mod.ts";
export type { ChartOHInputs, MeasuredChartOH } from "../_010_chartoh/mod.ts";
export {
  ChartOVRenderer,
  getChartOVDataConfigIssues,
  isChartOVDataJson,
} from "../_010_chartov/mod.ts";
export type { ChartOVInputs, MeasuredChartOV } from "../_010_chartov/mod.ts";
export {
  defineDiagramRenderer,
  DiagramBuilderOf,
} from "../_010_diagram/mod.ts";
export type {
  DiagramInputsOf,
  MeasuredDiagramOf,
} from "../_010_diagram/mod.ts";
export { getMapDataConfigIssues, MapRenderer } from "../_010_maps/mod.ts";
export type { MapInputs, MeasuredMap } from "../_010_maps/mod.ts";
export {
  getPieDataConfigIssues,
  isPieDataTransformed,
  PieRenderer,
} from "../_010_pie/mod.ts";
export type { MeasuredPie, PieInputs } from "../_010_pie/mod.ts";
export {
  getScatterDataConfigIssues,
  isScatterDataTransformed,
  ScatterRenderer,
} from "../_010_scatter/mod.ts";
export type { MeasuredScatter, ScatterInputs } from "../_010_scatter/mod.ts";
export {
  getTableDataConfigIssues,
  isTableDataJson,
  TableRenderer,
} from "../_010_table/mod.ts";
export type { MeasuredTable, TableInputs } from "../_010_table/mod.ts";
export {
  getTimeseriesDataConfigIssues,
  isTimeseriesDataJson,
  TimeseriesRenderer,
} from "../_010_timeseries/mod.ts";
export type {
  MeasuredTimeseries,
  TimeseriesInputs,
} from "../_010_timeseries/mod.ts";
