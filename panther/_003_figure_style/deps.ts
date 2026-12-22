// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  assert,
  m,
  ms,
  msOrNone,
  normalizeTo01,
  toPct0,
  typed,
} from "../_000_utils/mod.ts";
export type {
  AssertNoMissingKeys,
  CalendarType,
  MissingKeyPaths,
} from "../_000_utils/mod.ts";
export {
  Color,
  contrastColor,
  getAdjustedColor,
  getColor,
} from "../_001_color/mod.ts";
export type {
  ColorAdjustmentStrategy,
  ColorKeyOrString,
  ContinuousScaleConfig,
  ScaleConfig,
  ValuesColorFunc,
} from "../_001_color/mod.ts";
export {
  getBaseText,
  getBaseTextInfo,
  getFontsToRegister,
  getTextInfo,
} from "../_001_font/mod.ts";
export type {
  CustomStyleTextOptions,
  FontInfo,
  FontInfoOptions,
  TextInfo,
  TextInfoOptions,
  TextInfoUnkeyed,
  TextKeyDefaults,
} from "../_001_font/mod.ts";
export { msPadding, Padding } from "../_001_geometry/mod.ts";
export type { PaddingOptions } from "../_001_geometry/mod.ts";
export type {
  AreaStyle,
  CascadeArrowInfo,
  CascadeArrowInfoFunc,
  ChartConnectorInfo,
  ChartConnectorInfoFunc,
  ChartSeriesInfo,
  ChartSeriesInfoFunc,
  ChartValueInfo,
  ChartValueInfoFunc,
  DiagramBadgeInfo,
  DiagramBadgeInfoFunc,
  DiagramBandInfo,
  DiagramBandInfoFunc,
  DiagramEdgeInfo,
  DiagramEdgeInfoFunc,
  DiagramNodeInfo,
  DiagramNodeInfoFunc,
  DiagramNodeStyleOptions,
  DiagramTextInfo,
  DiagramTextInfoFunc,
  LineStyle,
  MapAreaInfo,
  MapAreaInfoFunc,
  MeasuredText,
  PieSliceInfo,
  PieSliceInfoFunc,
  PointStyle,
  PointType,
  RectStyle,
  ReferenceLineInfo,
  ReferenceLineInfoFunc,
  ScatterPointInfo,
  ScatterPointInfoFunc,
  TableCellInfo,
  TableCellInfoFunc,
  TableHeaderInfo,
  TableHeaderInfoFunc,
} from "../_001_render_system/mod.ts";
