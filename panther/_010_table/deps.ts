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
  MeasuredText,
  MemberSortConfig,
  Primitive,
  RenderContext,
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
  figureBackgroundOf,
} from "../_003_figure_style/mod.ts";
export type {
  MergedTableStyle,
  TableCellStyle,
  TableHeaderStyle,
} from "../_003_figure_style/mod.ts";
export {
  findFitScaleWithFloor,
  memoizeByScale,
  runFitSearch,
  settleMinWidth,
} from "../_006_scene/mod.ts";
export type { MembersAlongAxis } from "../_006_scene/mod.ts";
export {
  defineFigureRenderer,
  estimateMinSurroundsWidth,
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
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
} from "../_007_figure_core/mod.ts";
export type {
  DataConfigField,
  DataConfigIssue,
  FigureInputsBase,
  MeasuredFigureBase,
  ReadRows,
  ReadRowsCheck,
  UnpivotConfig,
  ValueRange,
} from "../_007_figure_core/mod.ts";
