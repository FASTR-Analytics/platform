// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  assertNotUndefined,
  createArray,
  getValidNumberOrUndefined,
  isBlankValue,
  sum,
} from "../_000_utils/mod.ts";
export type { JsonArray, JsonArrayRow } from "../_000_utils/mod.ts";
export { Coordinates, RectCoordsDims } from "../_001_geometry/mod.ts";
export {
  buildItem,
  createDimensionMember,
  itemCoordinate,
  measureWidestWord,
  sortDimensionMembers,
  toDimensionMember,
  withPaintedBounds,
  Z_INDEX,
} from "../_001_render_system/mod.ts";
export type {
  DimensionMember,
  FigureFitReport,
  FigureOverflowCause,
  Measured,
  MeasuredText,
  MemberSortConfig,
  Primitive,
  RenderContext,
  Renderer,
  SizeConstraints,
  TableCellInfo,
  TableCellInfoFunc,
  TableHeaderInfo,
  TableHeaderInfoFunc,
  TableHeaderSampleN,
} from "../_001_render_system/mod.ts";
export {
  applyTextColorStrategy,
  CustomFigureStyle,
} from "../_003_figure_style/mod.ts";
export type {
  MergedTableStyle,
  TableCellStyle,
  TableHeaderStyle,
} from "../_003_figure_style/mod.ts";
export {
  buildFitReport,
  estimateMinSurroundsWidth,
  findFitScaleWithFloor,
  floorOverflowCauses,
  generateSurroundsPrimitives,
  getColumnNamedTwiceIssues,
  getColumnNotInRowsIssues,
  getDimensionFields,
  getDimensionId,
  getNamesColumnNotPlacedIssues,
  getNoRowsIssues,
  getNotANumberIssues,
  getReadFields,
  getReadRowsCheck,
  getReadRowsOrThrow,
  getRowColumns,
  getTwoRowsOneValueIssues,
  measureSurrounds,
  memoizeByScale,
  renderFigureBackground,
  renderFigurePrimitives,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
  settleMinWidth,
} from "../_007_figure_core/mod.ts";
export type {
  DataConfigField,
  DataConfigIssue,
  FigureInputsBase,
  LegendInput,
  MeasuredSurrounds,
  MembersAlongAxis,
  ReadRows,
  ReadRowsCheck,
  UnpivotConfig,
  ValueRange,
} from "../_007_figure_core/mod.ts";
