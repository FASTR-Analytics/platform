// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  ALL_LONG_TABLE_AGGREGATES,
  DEFAULT_ROLLUP_SENTINEL,
  DEFAULT_SET_DELIMITER,
  EXPRESSION_VALUE_AGGREGATES,
  LongTableValidationError,
  SAMPLE_N_PREFIX,
  VALUE_COLUMN_AGGREGATES,
} from "./types.ts";
export type {
  DerivedDimension,
  DescribedColumn,
  DimensionValuesResult,
  InferConventions,
  ItemsResult,
  LongTableAggregate,
  LongTableColumn,
  LongTableColumnType,
  LongTableColumnValue,
  LongTableDimension,
  LongTableExpression,
  LongTableExpressionValue,
  LongTableFilter,
  LongTableGrainNames,
  LongTableOrder,
  LongTableQuery,
  LongTableRange,
  LongTableRow,
  LongTableSchema,
  LongTableTime,
  LongTableValue,
  PeriodBounds,
  PeriodFilter,
  ResolvedDimension,
  RowsResult,
  SqlColumn,
  SqlRowsResult,
} from "./types.ts";
export {
  caseHint,
  dimensionRemedy,
  findNonPeriod,
  foldName,
  getColumnType,
  getDerivedDimensions,
  getDimensionNames,
  getReachableComponents,
  getReachableGrains,
  getTimeConventions,
  hasControlCharacter,
  inferLongTableSchema,
  resolveDimension,
  TIME_VALUES_LIMIT,
  validateColumnName,
  validateLongTableSchema,
} from "./schema.ts";
export {
  coerceFilterValue,
  getFilterBindType,
  getLongTableQueryKey,
  getOutputNames,
  getValueOutputName,
  isBareIdentifier,
  isExpressionValue,
  isIngredientOnly,
  MAX_EXPRESSIONS,
  MAX_FILTER_VALUE_LENGTH,
  MAX_FILTER_VALUES,
  MAX_FILTERS,
  MAX_NAME_LENGTH,
  MAX_RANGES,
  MAX_VALUES,
  normalizeLongTableQuery,
  validateLongTableQuery,
} from "./query.ts";
export {
  EXPRESSION_FUNCTIONS,
  getExpressionIdentifiers,
  MAX_EXPRESSION_DEPTH,
  MAX_EXPRESSION_LENGTH,
  MAX_EXPRESSION_NODES,
  parseExpression,
} from "./_expression/parse.ts";
export type {
  BinaryOperator,
  ExpressionFunction,
  ExpressionNode,
} from "./_expression/parse.ts";
export { evaluateExpression } from "./_expression/evaluate.ts";
export type { ExpressionValues } from "./_expression/evaluate.ts";
export { resolvePeriodFilter } from "./period_filter.ts";
export { isOutsideSafeRange, toLongTableCell } from "./cell.ts";
export { compareOptionValues } from "./sort.ts";
