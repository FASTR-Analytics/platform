// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { BLANK_LABEL, BLANK_SENTINEL, t3 } from "../_000_utils/mod.ts";
export { getColor } from "../_001_color/mod.ts";
export type {
  ColorAdjustmentStrategy,
  ColorKeyOrString,
} from "../_001_color/mod.ts";
export type { TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  Coordinates,
  cutRcd,
  Dimensions,
  getRectAlignmentCoords,
  Padding,
  reachPastAxes,
  RectCoordsDims,
  unionExtents,
} from "../_001_geometry/mod.ts";
export type {
  AlignH,
  AlignV,
  CoordinatesOptions,
  PathSpec,
  Pt,
  RectCoordsDimsOptions,
} from "../_001_geometry/mod.ts";
export type {
  ChartConnectorInfo,
  ChartSeriesInfo,
  ChartSeriesInfoFunc,
  ChartValueInfo,
  ChartValueInfoFunc,
} from "./chart_info_types.ts";
export type { DimensionMember } from "./dimension_types.ts";
