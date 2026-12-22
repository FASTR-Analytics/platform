// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  BLANK_SENTINEL,
  getValidNumberOrUndefined,
} from "../_000_utils/mod.ts";
export type { JsonArray, JsonArrayRow } from "../_000_utils/mod.ts";
export type { TextInfoUnkeyed } from "../_001_font/mod.ts";
export { Coordinates, RectCoordsDims } from "../_001_geometry/mod.ts";
export type { Pt } from "../_001_geometry/mod.ts";
export {
  buildItem,
  getDimensionMembers,
  withPaintedHitBounds,
  Z_INDEX,
} from "../_001_render_system/mod.ts";
export type {
  DataDimension,
  FigureOverflowCause,
  MapAreaInfo,
  MapAreaInfoFunc,
  MapAreaPrimitive,
  MemberSortConfig,
  PathSegment,
  Primitive,
  PrimitiveItem,
  RenderContext,
  SizeConstraints,
} from "../_001_render_system/mod.ts";
export {
  CustomFigureStyle,
  figureBackgroundOf,
} from "../_003_figure_style/mod.ts";
export type {
  MapAreaStyle,
  MapDataLabelMode,
  MapProjection,
  MergedMapStyle,
  OutsideLabelPlacement,
} from "../_003_figure_style/mod.ts";
export {
  buildDataDimension,
  buildDataLabelTextStyle,
  buildDistanceField,
  calculateMinLabelSubChartExtent,
  calculateSubChartOuterInsets,
  defineFigureRenderer,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateTierHeaderAndLabelGapWidth,
  fieldTrack,
  generateResolvedFigureLabelPrimitives,
  getChartSizeConstraintsByMeasure,
  getColumnNamedTwiceIssues,
  getColumnNotInRowsIssues,
  getDimensionFields,
  getDimensionId,
  getEveryRowBlankIssues,
  getMemberIndex,
  getMemberIndices,
  getNamesColumnNotPlacedIssues,
  getNoRowsIssues,
  getNotANumberIssues,
  getReadRowsCheck,
  getReadRowsOrThrow,
  getRowColumns,
  getSubChartMembers,
  getTwoRowsOneValueIssues,
  hostOverflowAxes,
  insideLabelBoxDims,
  isAutoScaleLegendConfig,
  measureChart,
  measureChartWithAutofit,
  paneAxisSides,
  placeNearestBoxes,
  placeOutsideBoxes,
  resolveAutoScaleLegend,
  resolveFlooredContentScale,
  resolveLabelPlacement,
  scaledTrack,
  solveContentScale,
  subChartItemCoordinates,
  subChartPlotArea,
  tierHeadersStandAbove,
} from "../_007_figure_core/mod.ts";
export type {
  ChartComponentSizes,
  ChartProbeSizing,
  ContentScaleResult,
  DataConfigField,
  DataConfigIssue,
  DirectionalExtents,
  DistanceField,
  FigureInputsBase,
  LabelCandidate,
  LabelGeometry,
  LabelMode,
  LabelTrack,
  LegendInput,
  MeasuredChartLayout,
  MeasuredFigureBase,
  PaneGrid,
  ReadRows,
  ReadRowsCheck,
  Ring,
  SimplifiedChartConfig,
  SubChartMembers,
  UnpivotConfig,
  ValueRange,
} from "../_007_figure_core/mod.ts";
