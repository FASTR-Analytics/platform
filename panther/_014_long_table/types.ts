// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  FiscalYearRule,
  FullPeriodUnit,
  JsonArrayRow,
  PeriodBounds,
  PeriodType,
  PeriodUnit,
} from "./deps.ts";

export type { PeriodBounds };

export const DEFAULT_ROLLUP_SENTINEL = "__ALL";
export const DEFAULT_SET_DELIMITER = "|";
export const SAMPLE_N_PREFIX = "__n_";

export type LongTableColumnType = "text" | "integer" | "number";

export type LongTableColumn = { name: string; type: LongTableColumnType };

export type LongTableDimension = {
  column: string;
  kind: "category" | "set";
  delimiter?: string;
  caseInsensitive?: boolean;
  rollup?: { sentinel?: string };
};

export type LongTableGrainNames = Partial<
  Record<Exclude<PeriodType, "year-month">, string>
>;

export type LongTableTime = {
  column: string;
  grain: PeriodType;
  fiscalYear?: FiscalYearRule;
  grains?: LongTableGrainNames;
  components?: { month?: string; quarter?: string };
};

export type LongTableSchema = {
  columns: LongTableColumn[];
  values: string[];
  dimensions: LongTableDimension[];
  time?: LongTableTime;
  unitColumn?: string;
};

export type PeriodFilter =
  | { type: "range"; min: number; max: number }
  | { type: "from"; min: number }
  | { type: "last"; n: number; unit: PeriodUnit }
  | { type: "lastFull"; n: number; unit: FullPeriodUnit };

export const ALL_LONG_TABLE_AGGREGATES = [
  "SUM",
  "AVG",
  "COUNT",
  "COUNT_DISTINCT",
  "MIN",
  "MAX",
  "identity",
] as const;
export type LongTableAggregate = (typeof ALL_LONG_TABLE_AGGREGATES)[number];

// The aggregates whose column must be listed in `schema.values`. One list,
// read by the validator and by the description the zod twin puts on a value's
// `column`, so what a query's writer is told is what the validator applies.
export const VALUE_COLUMN_AGGREGATES = [
  "SUM",
  "AVG",
  "identity",
] as const satisfies readonly LongTableAggregate[];

// The aggregates an expression value takes: every one but identity, which is
// grouped by, and a grouped row expression would be a computed dimension.
export const EXPRESSION_VALUE_AGGREGATES = [
  "SUM",
  "AVG",
  "COUNT",
  "COUNT_DISTINCT",
  "MIN",
  "MAX",
] as const satisfies readonly Exclude<LongTableAggregate, "identity">[];

// A column value aggregates a column. An expression value aggregates a
// row-level expression over numeric columns, computed on each row before the
// aggregate sees it, so `as` is required: there is no column to default from.
export type LongTableColumnValue = {
  column: string;
  func: LongTableAggregate;
  as?: string;
};

export type LongTableExpressionValue = {
  expr: string;
  func: Exclude<LongTableAggregate, "identity">;
  as: string;
};

export type LongTableValue = LongTableColumnValue | LongTableExpressionValue;

export type LongTableFilter = { dim: string; values: (string | number)[] };

// A row-level bound on a numeric column, applied before aggregation.
export type LongTableRange = { column: string; min?: number; max?: number };

export type LongTableExpression = { name: string; expr: string };

// An output column to order by: a groupBy entry, a value output name or an
// expression name.
export type LongTableOrder = { name: string; dir: "asc" | "desc" };

export type LongTableQuery = {
  values: LongTableValue[];
  groupBy: string[];
  filters: LongTableFilter[];
  ranges?: LongTableRange[];
  periodFilter?: PeriodFilter;
  expressions?: LongTableExpression[];
  rollup?: { dim: string };
  sampleN?: boolean;
  orderBy?: LongTableOrder[];
  limit?: number;
};

export type LongTableRow = JsonArrayRow;

export type DerivedDimension =
  & { name: string }
  & (
    | { kind: "grain"; grain: Exclude<PeriodType, "year-month"> }
    | { kind: "component"; component: "month" | "quarter" }
  );

export type DescribedColumn = {
  name: string;
  type:
    | LongTableColumnType
    | "boolean"
    | "date"
    | "timestamp"
    | "time"
    | "uuid"
    | "unsupported";
  rawType: string;
  sample?: (string | number)[];
};

export type InferConventions = {
  unitColumn?: string;
  timeColumns?: Record<string, PeriodType>;
};

// `unknownFilterValues` lists, per filter, the requested values no row of the
// table holds, so a misspelled value is not read as an empty slice.
export type ItemsResult =
  | {
    status: "ok";
    items: LongTableRow[];
    periodBounds?: PeriodBounds;
    unknownFilterValues?: LongTableFilter[];
  }
  | {
    status: "too_many_items";
    periodBounds?: PeriodBounds;
    unknownFilterValues?: LongTableFilter[];
  }
  | { status: "no_data"; unknownFilterValues?: LongTableFilter[] };

export type DimensionValuesResult =
  | { status: "ok"; values: (string | number)[] }
  | { status: "too_many_values" }
  | { status: "no_values" };

export type RowsResult =
  | { status: "ok"; rows: LongTableRow[] }
  | { status: "no_data" };

// A column of a caller's SELECT: its output name, its type as a cell carries
// it, and DuckDB's own name for the type.
export type SqlColumn = LongTableColumn & { rawType: string };

export type SqlRowsResult =
  | { status: "ok"; columns: SqlColumn[]; rows: LongTableRow[] }
  | { status: "too_many_rows"; columns: SqlColumn[] }
  | { status: "no_data"; columns: SqlColumn[] };

// What a name in `groupBy` or a filter resolves to. The time column and the
// derived dimensions are integer categories that never fold.
export type ResolvedDimension =
  | {
    kind: "dimension";
    dimension: LongTableDimension;
    type: LongTableColumnType;
  }
  | { kind: "time"; column: string; grain: PeriodType }
  | { kind: "derived"; derived: DerivedDimension };

// Thrown by every validator here and by the engine's reads before SQL is
// built: the message names the offending field, so a caller can hand it back
// to whoever wrote the query.
export class LongTableValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LongTableValidationError";
  }
}
