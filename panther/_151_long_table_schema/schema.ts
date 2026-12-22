// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  ALL_LONG_TABLE_AGGREGATES,
  EXPRESSION_VALUE_AGGREGATES,
  VALUE_COLUMN_AGGREGATES,
  z,
  zFiscalYearRule,
  zJsonArrayRow,
  zPeriodType,
} from "./deps.ts";
import type {
  ConformsExactly,
  DescribedColumn,
  DimensionValuesResult,
  FullPeriodUnit,
  ItemsResult,
  LongTableAggregate,
  LongTableColumn,
  LongTableColumnValue,
  LongTableDimension,
  LongTableExpression,
  LongTableExpressionValue,
  LongTableFilter,
  LongTableOrder,
  LongTableQuery,
  LongTableRange,
  LongTableRow,
  LongTableSchema,
  LongTableTime,
  LongTableValue,
  PeriodBounds,
  PeriodFilter,
  PeriodUnit,
  RowsResult,
  SqlColumn,
  SqlRowsResult,
} from "./deps.ts";
import {
  type zFullPeriodUnit,
  zLongTableFilter,
  zPeriodFilter,
  type zPeriodUnit,
  zStringsOrNumbers,
} from "./filters.ts";

// Zod twins of the long-table wire types, each bound to its hand-written
// type in _014 by a conformance check, the twins in filters.ts included.
// Every object is strict: a query is written by hand, often by an AI, and a
// misspelled key that a lenient parser stripped would be intent silently
// ignored.

export const zLongTableColumnType = z.enum(["text", "integer", "number"]);

export const zLongTableColumn = z.strictObject({
  name: z.string(),
  type: zLongTableColumnType,
});
const _zLongTableColumnConforms: ConformsExactly<
  z.infer<typeof zLongTableColumn>,
  LongTableColumn
> = true;

export const zLongTableDimension = z.strictObject({
  column: z.string(),
  kind: z.enum(["category", "set"]),
  delimiter: z.string().optional(),
  caseInsensitive: z.boolean().optional(),
  rollup: z.strictObject({ sentinel: z.string().optional() }).optional(),
});
const _zLongTableDimensionConforms: ConformsExactly<
  z.infer<typeof zLongTableDimension>,
  LongTableDimension
> = true;

export const zLongTableTime = z.strictObject({
  column: z.string(),
  grain: zPeriodType,
  fiscalYear: zFiscalYearRule.optional(),
  grains: z.strictObject({
    "year-quarter": z.string().optional(),
    year: z.string().optional(),
  }).optional(),
  components: z.strictObject({
    month: z.string().optional(),
    quarter: z.string().optional(),
  }).optional(),
});
const _zLongTableTimeConforms: ConformsExactly<
  z.infer<typeof zLongTableTime>,
  LongTableTime
> = true;

export const zLongTableSchema = z.strictObject({
  columns: z.array(zLongTableColumn),
  values: z.array(z.string()),
  dimensions: z.array(zLongTableDimension),
  time: zLongTableTime.optional(),
  unitColumn: z.string().optional(),
});
const _zLongTableSchemaConforms: ConformsExactly<
  z.infer<typeof zLongTableSchema>,
  LongTableSchema
> = true;

const _zPeriodUnitConforms: ConformsExactly<
  z.infer<typeof zPeriodUnit>,
  PeriodUnit
> = true;

const _zFullPeriodUnitConforms: ConformsExactly<
  z.infer<typeof zFullPeriodUnit>,
  FullPeriodUnit
> = true;

const _zPeriodFilterConforms: ConformsExactly<
  z.infer<typeof zPeriodFilter>,
  PeriodFilter
> = true;

export const zLongTableAggregate = z.enum(ALL_LONG_TABLE_AGGREGATES);
const _zLongTableAggregateConforms: ConformsExactly<
  z.infer<typeof zLongTableAggregate>,
  LongTableAggregate
> = true;

export const zLongTableColumnValue = z.strictObject({
  column: z.string().describe(
    `A column of schema.columns, or "*" with COUNT. ${
      VALUE_COLUMN_AGGREGATES.join(", ")
    } need a numeric column listed in schema.values.`,
  ),
  func: zLongTableAggregate,
  as: z.string().optional(),
});
const _zLongTableColumnValueConforms: ConformsExactly<
  z.infer<typeof zLongTableColumnValue>,
  LongTableColumnValue
> = true;

// The description tells a query's writer, usually an AI, when to write an
// expression value: the row-level arithmetic an aggregate consumes, where
// `expressions` are arithmetic over the aggregated values.
export const zLongTableExpressionValue = z.strictObject({
  expr: z.string().describe(
    "Arithmetic over numeric columns of schema.columns, computed on each row before func aggregates it: an average of per-row ratios (AVG of numerator / denominator), a difference or ratio under MIN or MAX, a COUNT of rows with a non-null result. SUM and AVG need every column listed in schema.values. A column name that is not a bare identifier is written in backticks. Arithmetic over the aggregated values is `expressions`, not this.",
  ),
  func: z.enum(EXPRESSION_VALUE_AGGREGATES),
  as: z.string().describe(
    "The output name; required, since there is no column to default from.",
  ),
});
const _zLongTableExpressionValueConforms: ConformsExactly<
  z.infer<typeof zLongTableExpressionValue>,
  LongTableExpressionValue
> = true;

export const zLongTableValue = z.union([
  zLongTableColumnValue,
  zLongTableExpressionValue,
]);
const _zLongTableValueConforms: ConformsExactly<
  z.infer<typeof zLongTableValue>,
  LongTableValue
> = true;

const _zLongTableFilterConforms: ConformsExactly<
  z.infer<typeof zLongTableFilter>,
  LongTableFilter
> = true;

export const zLongTableRange = z.strictObject({
  column: z.string(),
  min: z.number().optional(),
  max: z.number().optional(),
});
const _zLongTableRangeConforms: ConformsExactly<
  z.infer<typeof zLongTableRange>,
  LongTableRange
> = true;

export const zLongTableExpression = z.strictObject({
  name: z.string(),
  expr: z.string(),
});
const _zLongTableExpressionConforms: ConformsExactly<
  z.infer<typeof zLongTableExpression>,
  LongTableExpression
> = true;

export const zLongTableOrder = z.strictObject({
  name: z.string(),
  dir: z.enum(["asc", "desc"]),
});
const _zLongTableOrderConforms: ConformsExactly<
  z.infer<typeof zLongTableOrder>,
  LongTableOrder
> = true;

export const zLongTableQuery = z.strictObject({
  values: z.array(zLongTableValue),
  groupBy: z.array(z.string()),
  filters: z.array(zLongTableFilter),
  ranges: z.array(zLongTableRange).optional(),
  periodFilter: zPeriodFilter.optional(),
  expressions: z.array(zLongTableExpression).optional(),
  rollup: z.strictObject({ dim: z.string() }).optional(),
  sampleN: z.boolean().optional(),
  orderBy: z.array(zLongTableOrder).optional(),
  limit: z.number().optional(),
});
const _zLongTableQueryConforms: ConformsExactly<
  z.infer<typeof zLongTableQuery>,
  LongTableQuery
> = true;

export const zLongTableRow: z.ZodType<LongTableRow> = zJsonArrayRow;

// What the reads return, for an app that sends them on as an op's output.
// Strict too: an output schema is closed in JSON Schema, so a parse that
// accepted an extra key would pass what a client refuses.

export const zPeriodBounds = z.strictObject({
  min: z.number(),
  max: z.number(),
});
const _zPeriodBoundsConforms: ConformsExactly<
  z.infer<typeof zPeriodBounds>,
  PeriodBounds
> = true;

export const zItemsResult = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ok"),
    items: z.array(zLongTableRow),
    periodBounds: zPeriodBounds.optional(),
    unknownFilterValues: z.array(zLongTableFilter).optional(),
  }),
  z.strictObject({
    status: z.literal("too_many_items"),
    periodBounds: zPeriodBounds.optional(),
    unknownFilterValues: z.array(zLongTableFilter).optional(),
  }),
  z.strictObject({
    status: z.literal("no_data"),
    unknownFilterValues: z.array(zLongTableFilter).optional(),
  }),
]);
const _zItemsResultConforms: ConformsExactly<
  z.infer<typeof zItemsResult>,
  ItemsResult
> = true;

export const zDimensionValuesResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ok"), values: zStringsOrNumbers }),
  z.strictObject({ status: z.literal("too_many_values") }),
  z.strictObject({ status: z.literal("no_values") }),
]);
const _zDimensionValuesResultConforms: ConformsExactly<
  z.infer<typeof zDimensionValuesResult>,
  DimensionValuesResult
> = true;

export const zRowsResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ok"), rows: z.array(zLongTableRow) }),
  z.strictObject({ status: z.literal("no_data") }),
]);
const _zRowsResultConforms: ConformsExactly<
  z.infer<typeof zRowsResult>,
  RowsResult
> = true;

export const zSqlColumn = z.strictObject({
  name: z.string(),
  type: zLongTableColumnType,
  rawType: z.string(),
});
const _zSqlColumnConforms: ConformsExactly<
  z.infer<typeof zSqlColumn>,
  SqlColumn
> = true;

export const zSqlRowsResult = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ok"),
    columns: z.array(zSqlColumn),
    rows: z.array(zLongTableRow),
  }),
  z.strictObject({
    status: z.literal("too_many_rows"),
    columns: z.array(zSqlColumn),
  }),
  z.strictObject({
    status: z.literal("no_data"),
    columns: z.array(zSqlColumn),
  }),
]);
const _zSqlRowsResultConforms: ConformsExactly<
  z.infer<typeof zSqlRowsResult>,
  SqlRowsResult
> = true;

export const zDescribedColumn = z.strictObject({
  name: z.string(),
  type: z.enum([
    "text",
    "integer",
    "number",
    "boolean",
    "date",
    "timestamp",
    "time",
    "uuid",
    "unsupported",
  ]),
  rawType: z.string(),
  sample: zStringsOrNumbers.optional(),
});
const _zDescribedColumnConforms: ConformsExactly<
  z.infer<typeof zDescribedColumn>,
  DescribedColumn
> = true;
