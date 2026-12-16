// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  getPeriodTypeFromValue,
  getValidNumberOrUndefined,
  isBlankValue,
  type JsonArray,
  type JsonArrayRow,
  MAX_PERIOD_YEAR,
  MIN_PERIOD_YEAR,
  type PeriodType,
} from "./deps.ts";
import {
  type ChartOVOrOHProportional,
  getDimensionId,
  getUncertaintyMemberId,
} from "./common_data_transform.ts";
import {
  isRowBasedUncertainty,
  type SecondValueAxisDataConfig,
  type UncertaintyConfig,
} from "./types.ts";
import type { ReadRows, UnpivotConfig } from "./unpivot.ts";

export type DataConfigIssueCode =
  | "no-rows"
  | "no-from-columns"
  | "column-not-in-rows"
  | "column-named-twice"
  | "companion-not-in-from"
  | "made-column-in-rows"
  | "names-column-not-placed"
  | "member-not-in-rows"
  | "not-a-number"
  | "negative-value"
  | "not-a-period"
  | "every-row-blank"
  | "two-rows-one-value"
  | "proportional-conflict"
  | "every-series-on-second-value-axis";

export type DataConfigIssue = {
  code: DataConfigIssueCode;
  // The field in the data config, as a zod issue's path; [] for the rows or
  // the config as a whole.
  path: (string | number)[];
  message: string;
};

export class DataConfigError extends Error {
  readonly issues: DataConfigIssue[];

  constructor(issues: DataConfigIssue[]) {
    super(issues.map((issue) => issue.message).join("\n"));
    this.name = "DataConfigError";
    this.issues = issues;
  }
}

export function assertNoDataConfigIssues(issues: DataConfigIssue[]): void {
  if (issues.length > 0) {
    throw new DataConfigError(issues);
  }
}

export type DataConfigField = {
  path: (string | number)[];
  column: string;
};

export type IndexedRow = { index: number; row: JsonArrayRow };

export function indexRows(jsonArray: JsonArray): IndexedRow[] {
  return jsonArray.map((row, index) => ({ index, row }));
}

export function getRowColumns(rows: JsonArrayRow[]): string[] {
  const columns = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      columns.add(key);
    }
  }
  return [...columns];
}

export function getDimensionFields(
  dimensionProps: Record<string, string | undefined>,
): DataConfigField[] {
  return Object.entries(dimensionProps).flatMap(([key, column]) =>
    column === undefined ? [] : [{ path: [key], column }]
  );
}

// The fields whose cells a rule reads: one field for each column some row
// holds, so a column two fields name is read once.
export function getReadFields(
  fields: DataConfigField[],
  held: Set<string>,
): DataConfigField[] {
  const read = new Set<string>();
  return fields.filter((field) => {
    if (!held.has(field.column) || read.has(field.column)) {
      return false;
    }
    read.add(field.column);
    return true;
  });
}

///////////////////////////////////////////////////////////////////////////////
// The rules every figure's check composes
///////////////////////////////////////////////////////////////////////////////

// The unpivot's rules, read on the given rows. A column it folds or fills a
// companion from is looked for only where there are rows to fold.
export function getUnpivotIssues(
  jsonArray: JsonArray,
  unpivot: UnpivotConfig,
): DataConfigIssue[] {
  const companions = Object.entries(unpivot.companions ?? {});
  const fromFields = unpivot.from.map((column, i): DataConfigField => ({
    path: ["unpivot", "from", i],
    column,
  }));
  const givenCompanionFields = companions.flatMap(([companionColumn, byFrom]) =>
    Object.entries(byFrom).map(([fromColumn, column]): DataConfigField => ({
      path: ["unpivot", "companions", companionColumn, fromColumn],
      column,
    }))
  );
  const madeFields: DataConfigField[] = [
    { path: ["unpivot", "namesTo"], column: unpivot.namesTo },
    { path: ["unpivot", "valuesTo"], column: unpivot.valuesTo },
    ...companions.map(([companionColumn]) => ({
      path: ["unpivot", "companions", companionColumn],
      column: companionColumn,
    })),
  ];
  const columns = getRowColumns(jsonArray);
  return [
    ...getNoFromColumnsIssues(unpivot.from),
    ...(jsonArray.length === 0 ? [] : getColumnNotInRowsIssues(
      [...fromFields, ...givenCompanionFields],
      columns,
    )),
    ...getColumnNamedTwiceIssues(fromFields),
    ...getColumnNamedTwiceIssues(madeFields),
    ...getCompanionNotInFromIssues(unpivot),
    ...getMadeColumnInRowsIssues(madeFields, columns),
  ];
}

export function getNoFromColumnsIssues(from: string[]): DataConfigIssue[] {
  return from.length === 0
    ? [{
      code: "no-from-columns",
      path: ["unpivot", "from"],
      message:
        "unpivot.from names no column, and an unpivot folds at least one.",
    }]
    : [];
}

export function getCompanionNotInFromIssues(
  unpivot: UnpivotConfig,
): DataConfigIssue[] {
  const from = new Set(unpivot.from);
  const fromText = unpivot.from.length === 0
    ? "unpivot.from names no column."
    : `unpivot.from names ${listMemberIds(unpivot.from)}.`;
  return Object.entries(unpivot.companions ?? {}).flatMap((
    [companionColumn, byFrom],
  ) =>
    Object.keys(byFrom).filter((key) => !from.has(key)).map((key) => {
      const path = ["unpivot", "companions", companionColumn, key];
      return {
        code: "companion-not-in-from" as const,
        path,
        message: `${formatPath(path)} fills companion column ${
          quote(companionColumn)
        } for column ${
          quote(key)
        }, which unpivot.from does not name. ${fromText}`,
      };
    })
  );
}

// A made column never takes the name of a column a given row holds, folded
// and companion columns among them, so the rule has no case to explain; a
// carried one would put two cells under one name.
export function getMadeColumnInRowsIssues(
  madeFields: DataConfigField[],
  columns: string[],
): DataConfigIssue[] {
  const held = new Set(columns);
  return madeFields.filter((field) => held.has(field.column)).map((field) => ({
    code: "made-column-in-rows",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, which the rows already hold, and a column the unpivot makes needs a name of its own.`,
  }));
}

// The made rows of one given row differ only in the cells the unpivot makes,
// so with two or more from columns some field splits by the names column, or
// they give one value.
export function getNamesColumnNotPlacedIssues(
  unpivot: UnpivotConfig | undefined,
  dimensionProps: Record<string, string | undefined>,
  uncertainty?: UncertaintyConfig,
): DataConfigIssue[] {
  if (unpivot === undefined || unpivot.from.length < 2) {
    return [];
  }
  const uncertaintyField: [string, string][] =
    uncertainty !== undefined && isRowBasedUncertainty(uncertainty)
      ? [["uncertainty.uncertaintyProp", uncertainty.uncertaintyProp]]
      : [];
  const placing = [...Object.entries(dimensionProps), ...uncertaintyField];
  return placing.some(([, column]) => column === unpivot.namesTo) ? [] : [{
    code: "names-column-not-placed",
    path: ["unpivot", "namesTo"],
    message: `unpivot.namesTo names column ${
      quote(unpivot.namesTo)
    }, which no field splits by, and unpivot.from names ${unpivot.from.length} columns, so one of ${
      listWithOr(placing.map(([field]) => field))
    } must name it to split them.`,
  }];
}

// With a split field, the rows are refused only because the split has no
// member: a map draws its areas from its geography with no rows.
export function getNoRowsIssues(
  rows: IndexedRow[],
  splitField?: DataConfigField,
): DataConfigIssue[] {
  if (rows.length > 0) {
    return [];
  }
  return [{
    code: "no-rows",
    path: [],
    message: splitField === undefined
      ? "There are no rows to draw."
      : `There are no rows, so ${
        formatPath(splitField.path)
      } has no member to lay out.`,
  }];
}

// A field that names a column no row holds is a misspelling, never a column
// of blanks.
export function getColumnNotInRowsIssues(
  fields: DataConfigField[],
  columns: string[],
): DataConfigIssue[] {
  const held = new Set(columns);
  const heldText = columns.length === 0
    ? "The rows hold no column."
    : `The rows hold ${listWithAnd(columns.map(quote))}.`;
  return fields.filter((field) => !held.has(field.column)).map((field) => ({
    code: "column-not-in-rows",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, which no row holds. ${heldText}`,
  }));
}

// Two fields never name one column: each dimension is named from its prop, an
// unpivot folds a column once, and each column it makes takes a name of its
// own.
export function getColumnNamedTwiceIssues(
  fields: DataConfigField[],
): DataConfigIssue[] {
  const issues: DataConfigIssue[] = [];
  const firstByColumn = new Map<string, DataConfigField>();
  for (const field of fields) {
    const first = firstByColumn.get(field.column);
    if (first === undefined) {
      firstByColumn.set(field.column, field);
      continue;
    }
    issues.push({
      code: "column-named-twice",
      path: field.path,
      message: `${formatPath(field.path)} names column ${
        quote(field.column)
      }, which ${formatPath(first.path)} names too.`,
    });
  }
  return issues;
}

export function isNumberCell(value: unknown): boolean {
  return isBlankValue(value) || getValidNumberOrUndefined(value) !== undefined;
}

export function getNotANumberIssues(
  read: ReadRows,
  field: DataConfigField,
): DataConfigIssue[] {
  const cells = getCells(read, field.column).filter((cell) =>
    !isNumberCell(cell.value)
  );
  return cells.length === 0 ? [] : [{
    code: "not-a-number",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, and ${countCells(cells.length, "is not a number", "are not numbers")}: ${
      describeCells(cells)
    }.`,
  }];
}

export function getNegativeValueIssues(
  read: ReadRows,
  field: DataConfigField,
): DataConfigIssue[] {
  const cells = getCells(read, field.column).filter((cell) =>
    (getValidNumberOrUndefined(cell.value) ?? 0) < 0
  );
  return cells.length === 0 ? [] : [{
    code: "negative-value",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, and ${
      cells.length === 1
        ? "1 of its values is below zero"
        : `${cells.length} of its values are below zero`
    }, which a pie cannot draw: ${describeCells(cells)}.`,
  }];
}

const PERIOD_FORMAT: Record<PeriodType, string> = {
  "year": `a year from ${MIN_PERIOD_YEAR} to ${MAX_PERIOD_YEAR}, such as 2024`,
  "year-quarter": "YYYYQ, such as 20241",
  "year-month": "YYYYMM, such as 202403",
};

export function isPeriodCell(value: unknown, periodType: PeriodType): boolean {
  return (typeof value === "number" || typeof value === "string") &&
    getPeriodTypeFromValue(value) === periodType;
}

// A blank period leaves its row out, so only a cell that holds something is
// read as a period.
export function getNotAPeriodIssues(
  read: ReadRows,
  field: DataConfigField,
  periodType: PeriodType,
): DataConfigIssue[] {
  const cells = getCells(read, field.column).filter((cell) =>
    !isBlankValue(cell.value) && !isPeriodCell(cell.value, periodType)
  );
  const describe = (value: unknown) => {
    const other = typeof value === "number" || typeof value === "string"
      ? getPeriodTypeFromValue(value)
      : undefined;
    return other === undefined
      ? formatCell(value)
      : `${formatCell(value)} (a ${other} period)`;
  };
  return cells.length === 0 ? [] : [{
    code: "not-a-period",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, and ${
      countCells(
        cells.length,
        `is not a ${periodType} period`,
        `are not ${periodType} periods`,
      )
    } (${PERIOD_FORMAT[periodType]}): ${describeCells(cells, describe)}.`,
  }];
}

// Where periodProp names the names column, each from column's name is the
// period of its made rows, so a name is read as a period once, whatever the
// rows.
export function getFromNotAPeriodIssues(
  unpivot: UnpivotConfig,
  periodType: PeriodType,
): DataConfigIssue[] {
  return unpivot.from.flatMap((fromColumn, i) => {
    const path = ["unpivot", "from", i];
    return isPeriodCell(fromColumn, periodType) ? [] : [{
      code: "not-a-period" as const,
      path,
      message: `${formatPath(path)} is ${
        quote(fromColumn)
      }, which is not a ${periodType} period (${
        PERIOD_FORMAT[periodType]
      }), and periodProp names the names column ${
        quote(unpivot.namesTo)
      }, which holds each from column's name as its period.`,
    }];
  });
}

// A row whose period or map area is blank is left out; with every row left
// out there is nothing to place, or for a split map no member to lay out.
export function getEveryRowBlankIssues(
  rows: IndexedRow[],
  isLeftOut: (row: JsonArrayRow) => boolean,
  field: DataConfigField,
  what: "period" | "map area",
  splitField?: DataConfigField,
): DataConfigIssue[] {
  if (rows.length === 0 || rows.some(({ row }) => !isLeftOut(row))) {
    return [];
  }
  const consequence = splitField === undefined
    ? ""
    : `, so ${formatPath(splitField.path)} has no member to lay out`;
  return [{
    code: "every-row-blank",
    path: field.path,
    message: `${formatPath(field.path)} names column ${
      quote(field.column)
    }, which is blank in every row, and a row with a blank ${what} is left out${consequence}.`,
  }];
}

// One row per value, whatever its cells hold: a row's key is its member id
// under each key field, so two rows with one key give the same values. Rows
// are counted and named as given. Where no field splits by the names column,
// every made row of a given row shares its key, which names-column-not-placed
// reports, so only made rows of two given rows are a pair.
export function getTwoRowsOneValueIssues(
  rows: IndexedRow[],
  keyFields: DataConfigField[],
  namedColumns: Set<string>,
  rowsLabel: string | undefined,
  namesColumnSplits: boolean,
): DataConfigIssue[] {
  const firstByKey = new Map<string, IndexedRow>();
  const repeated = new Set<number>();
  let pair: [IndexedRow, IndexedRow] | undefined;
  for (const indexed of rows) {
    const key = JSON.stringify(
      keyFields.map((field) => getDimensionId(indexed.row, field.column)),
    );
    const first = firstByKey.get(key);
    if (first === undefined) {
      firstByKey.set(key, indexed);
      continue;
    }
    if (!namesColumnSplits && first.index === indexed.index) {
      continue;
    }
    repeated.add(indexed.index);
    pair ??= [first, indexed];
  }
  if (pair === undefined) {
    return [];
  }
  const [a, b] = pair;
  const nRepeated = repeated.size;
  const given = keyFields.length === 0
    ? "give every value, since no prop splits the rows"
    : `both hold ${
      listWithAnd(keyFields.map((field) =>
        `${formatCell(a.row[field.column])} in ${quote(field.column)} (${
          formatPath(field.path)
        })`
      ))
    }`;
  const differing = getRowColumns([a.row, b.row]).filter((column) =>
    !namedColumns.has(column) && !isSameCell(a.row[column], b.row[column])
  );
  const differ = differing.length === 0
    ? "and hold the same cells in every other column"
    : `and differ in ${differing.length === 1 ? "column" : "columns"} ${
      listWithAnd(differing.map(quote))
    }, which no field names`;
  const counted = rowsLabel === undefined
    ? nRepeated === 1
      ? "Two rows give one value."
      : `${nRepeated} rows give a value an earlier row gives.`
    : nRepeated === 1
    ? `Two of the ${rowsLabel} give one value.`
    : `${nRepeated} of the ${rowsLabel} give a value an earlier one gives.`;
  return [{
    code: "two-rows-one-value",
    path: [],
    message: `${counted} Rows ${a.index} and ${b.index} ${given}, ${differ}.`,
  }];
}

export function getProportionalConflictIssues(
  proportional: ChartOVOrOHProportional | undefined,
  tierOrLaneKey: "tiers" | "lanes",
): DataConfigIssue[] {
  return proportional?.panes === true && proportional[tierOrLaneKey] === false
    ? [{
      code: "proportional-conflict",
      path: ["proportional", "panes"],
      message:
        `proportional.panes is true, which needs proportional.${tierOrLaneKey}, and proportional.${tierOrLaneKey} is false.`,
    }]
    : [];
}

// The series members are the ones the transform builds: the ids of the series
// column in the rows the figure places. An id that names no member assigns
// nothing, and a second value axis that assigns none is not drawn, so only
// one that leaves the first value axis no series is an issue.
export function getEverySeriesOnSecondValueAxisIssues(
  rows: IndexedRow[],
  seriesProp: string | undefined,
  secondValueAxis: SecondValueAxisDataConfig | undefined,
): DataConfigIssue[] {
  if (secondValueAxis === undefined || seriesProp === undefined) {
    return [];
  }
  if (!getRowColumns(rows.map(({ row }) => row)).includes(seriesProp)) {
    return [];
  }
  const members = [
    ...new Set(rows.map(({ row }) => getDimensionId(row, seriesProp))),
  ];
  const assigned = new Set(secondValueAxis.seriesMemberIds);
  return members.length === 0 || !members.every((id) => assigned.has(id))
    ? []
    : [{
      code: "every-series-on-second-value-axis",
      path: ["secondValueAxis", "seriesMemberIds"],
      message: `secondValueAxis.seriesMemberIds names every series member, ${
        listMemberIds(members)
      }, so the first value axis would measure none.`,
    }];
}

///////////////////////////////////////////////////////////////////////////////
// Uncertainty
///////////////////////////////////////////////////////////////////////////////

type UncertaintyMemberKey = "peMemberId" | "ubMemberId" | "lbMemberId";

const UNCERTAINTY_MEMBER_KEYS: UncertaintyMemberKey[] = [
  "peMemberId",
  "ubMemberId",
  "lbMemberId",
];

type RowBasedUncertainty = Extract<
  UncertaintyConfig,
  { uncertaintyProp: string }
>;

export function getUncertaintyColumnFields(
  uncertainty: UncertaintyConfig | undefined,
): DataConfigField[] {
  if (uncertainty === undefined) {
    return [];
  }
  if (isRowBasedUncertainty(uncertainty)) {
    return [{
      path: ["uncertainty", "uncertaintyProp"],
      column: uncertainty.uncertaintyProp,
    }];
  }
  return [
    { path: ["uncertainty", "ubProp"], column: uncertainty.ubProp },
    { path: ["uncertainty", "lbProp"], column: uncertainty.lbProp },
  ];
}

// What an uncertainty config gets wrong without its rows: an uncertaintyProp
// that is a dimension.
export function getUncertaintyConfigIssues(
  uncertainty: UncertaintyConfig | undefined,
  dimensionFields: DataConfigField[],
): DataConfigIssue[] {
  if (uncertainty === undefined || !isRowBasedUncertainty(uncertainty)) {
    return [];
  }
  const dimension = dimensionFields.find((field) =>
    field.column === uncertainty.uncertaintyProp
  );
  return dimension === undefined ? [] : [{
    code: "column-named-twice",
    path: ["uncertainty", "uncertaintyProp"],
    message: `uncertainty.uncertaintyProp names column ${
      quote(uncertainty.uncertaintyProp)
    }, which ${formatPath(dimension.path)} splits by.`,
  }];
}

export function getMemberNotInRowsIssues(
  rows: IndexedRow[],
  uncertainty: RowBasedUncertainty,
): DataConfigIssue[] {
  const prop = uncertainty.uncertaintyProp;
  const held = [
    ...new Set(
      rows.filter(({ row }) => !isBlankValue(row[prop])).map(({ row }) =>
        getUncertaintyMemberId(row, prop)
      ),
    ),
  ];
  const heldSet = new Set(held);
  const heldText = held.length === 0
    ? "Its cells are blank."
    : `Its cells hold ${listMemberIds(held)}.`;
  return UNCERTAINTY_MEMBER_KEYS.filter((key) => !heldSet.has(uncertainty[key]))
    .map((key) => ({
      code: "member-not-in-rows",
      path: ["uncertainty", key],
      message: `uncertainty.${key} is ${
        quote(uncertainty[key])
      }, which no row's ${quote(prop)} cell holds. ${heldText}`,
    }));
}

function getRowsByUncertaintyMember(
  rows: IndexedRow[],
  uncertainty: UncertaintyConfig | undefined,
): { rows: IndexedRow[]; label: string | undefined }[] {
  if (uncertainty === undefined || !isRowBasedUncertainty(uncertainty)) {
    return [{ rows, label: undefined }];
  }
  const prop = uncertainty.uncertaintyProp;
  return UNCERTAINTY_MEMBER_KEYS.map((key) => ({
    rows: rows.filter(({ row }) =>
      getUncertaintyMemberId(row, prop) === uncertainty[key]
    ),
    label: `rows whose ${quote(prop)} is ${quote(uncertainty[key])}`,
  }));
}

///////////////////////////////////////////////////////////////////////////////
// Chart-ov, chart-oh, the timeseries and the pie
///////////////////////////////////////////////////////////////////////////////

// Every issue of the dimension props, the value prop and the uncertainty
// that chart-ov, chart-oh, the timeseries and the pie share; the rows a
// figure leaves out (isPlaced false) give no value. The rows can be keyed
// when every dimension prop names a column they hold and no two name one,
// and with uncertainty in rows its member column is held and is no
// dimension.
export function getValuePropDataConfigIssues(
  read: ReadRows,
  config: {
    valueProp: string;
    dimensionProps: Record<string, string | undefined>;
    uncertainty?: UncertaintyConfig;
  },
  isPlaced: (row: JsonArrayRow) => boolean,
): DataConfigIssue[] {
  const { valueProp, dimensionProps, uncertainty } = config;
  const dimensionFields = getDimensionFields(dimensionProps);
  const dimensionNamedTwice = getColumnNamedTwiceIssues(dimensionFields);
  const namesColumnNotPlaced = getNamesColumnNotPlacedIssues(
    read.unpivot,
    dimensionProps,
    uncertainty,
  );
  const uncertaintyConfigIssues = getUncertaintyConfigIssues(
    uncertainty,
    dimensionFields,
  );
  const issues = [
    ...dimensionNamedTwice,
    ...namesColumnNotPlaced,
    ...uncertaintyConfigIssues,
  ];
  const { rows } = read;
  if (rows.length === 0) {
    return issues;
  }
  const columns = getRowColumns(rows.map(({ row }) => row));
  const held = new Set(columns);
  const valueField: DataConfigField = {
    path: ["valueProp"],
    column: valueProp,
  };
  const uncertaintyFields = getUncertaintyColumnFields(uncertainty);
  issues.push(
    ...getColumnNotInRowsIssues(
      [...dimensionFields, valueField, ...uncertaintyFields],
      columns,
    ),
  );
  const rowBased = uncertainty !== undefined &&
      isRowBasedUncertainty(uncertainty)
    ? uncertainty
    : undefined;
  if (rowBased !== undefined && held.has(rowBased.uncertaintyProp)) {
    issues.push(...getMemberNotInRowsIssues(rows, rowBased));
  }
  const numberFields = rowBased === undefined
    ? [valueField, ...uncertaintyFields]
    : [valueField];
  for (const field of getReadFields(numberFields, held)) {
    issues.push(...getNotANumberIssues(read, field));
  }
  const canKeyRows = dimensionFields.every((field) => held.has(field.column)) &&
    dimensionNamedTwice.length === 0 &&
    (rowBased === undefined ||
      (held.has(rowBased.uncertaintyProp) &&
        uncertaintyConfigIssues.length === 0));
  if (canKeyRows) {
    const namedColumns = getNamedColumns(config);
    const placedRows = rows.filter(({ row }) => isPlaced(row));
    for (
      const { rows: memberRows, label } of getRowsByUncertaintyMember(
        placedRows,
        uncertainty,
      )
    ) {
      issues.push(
        ...getTwoRowsOneValueIssues(
          memberRows,
          dimensionFields,
          namedColumns,
          label,
          namesColumnNotPlaced.length === 0,
        ),
      );
    }
  }
  return issues;
}

// Every column a field of the data config names, so a pair of rows is told
// apart by the columns no field names.
function getNamedColumns(
  config: {
    valueProp: string;
    dimensionProps: Record<string, string | undefined>;
    uncertainty?: UncertaintyConfig;
  },
): Set<string> {
  return new Set([
    config.valueProp,
    ...getDimensionFields(config.dimensionProps).map((field) => field.column),
    ...getUncertaintyColumnFields(config.uncertainty).map((field) =>
      field.column
    ),
  ]);
}

///////////////////////////////////////////////////////////////////////////////
// Message helpers
///////////////////////////////////////////////////////////////////////////////

const N_CELLS_NAMED = 3;

// A cell is named by its given row, and a cell the unpivot made also by the
// given column it came from, but a names cell by its row alone.
type Cell = { index: number; value: unknown; givenColumn: string | undefined };

// A carried column's cell is one cell of its given row, however many made
// rows repeat it.
function getCells(read: ReadRows, column: string): Cell[] {
  const getGivenColumn = getGivenColumnReader(read.unpivot, column);
  if (getGivenColumn === undefined) {
    const named = new Set<number>();
    return read.rows.flatMap(({ index, row }) => {
      if (named.has(index)) {
        return [];
      }
      named.add(index);
      return [{ index, value: row[column], givenColumn: undefined }];
    });
  }
  return read.rows.map(({ index, row }) => ({
    index,
    value: row[column],
    givenColumn: getGivenColumn(row),
  }));
}

// A made row's names cell is its from column's name, so it tells which given
// column each of its made cells came from; undefined for a column the unpivot
// carries. A names cell itself is a column's name, which no given cell holds,
// so it is named by its row alone.
function getGivenColumnReader(
  unpivot: UnpivotConfig | undefined,
  column: string,
): ((row: JsonArrayRow) => string | undefined) | undefined {
  if (unpivot === undefined) {
    return undefined;
  }
  if (column === unpivot.namesTo) {
    return () => undefined;
  }
  const fromColumnOf = (row: JsonArrayRow) => String(row[unpivot.namesTo]);
  if (column === unpivot.valuesTo) {
    return fromColumnOf;
  }
  const byFrom = unpivot.companions?.[column];
  if (byFrom === undefined) {
    return undefined;
  }
  const givenByFrom = new Map(Object.entries(byFrom));
  return (row) => givenByFrom.get(fromColumnOf(row));
}

// A key that is not an identifier, as a column's name under
// unpivot.companions may be, is written in brackets, so it reads as one key.
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function formatPath(path: (string | number)[]): string {
  return path.map((part, i) => {
    if (typeof part === "number") {
      return `[${part}]`;
    }
    if (!IDENTIFIER.test(part)) {
      return `[${quote(part)}]`;
    }
    return i === 0 ? part : `.${part}`;
  }).join("");
}

function quote(text: string): string {
  return JSON.stringify(text);
}

function formatCell(value: unknown): string {
  if (isBlankValue(value)) {
    return "a blank";
  }
  return typeof value === "number" ? String(value) : quote(String(value));
}

function isSameCell(a: unknown, b: unknown): boolean {
  if (isBlankValue(a) || isBlankValue(b)) {
    return isBlankValue(a) && isBlankValue(b);
  }
  return String(a) === String(b);
}

function listWithAnd(items: string[]): string {
  return items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const N_MEMBERS_NAMED = 10;

function listMemberIds(ids: string[]): string {
  const named = ids.slice(0, N_MEMBERS_NAMED).map(quote);
  const nMore = ids.length - named.length;
  return nMore > 0
    ? `${named.join(", ")} and ${nMore} more`
    : listWithAnd(named);
}

function listWithOr(items: string[]): string {
  return items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

function countCells(n: number, isWhat: string, areWhat: string): string {
  return n === 1 ? `1 of its cells ${isWhat}` : `${n} of its cells ${areWhat}`;
}

function describeCells(
  cells: Cell[],
  describe: (value: unknown) => string = formatCell,
): string {
  const named = cells.slice(0, N_CELLS_NAMED).map((cell) =>
    `${describe(cell.value)} in ${
      cell.givenColumn === undefined
        ? ""
        : `column ${quote(cell.givenColumn)} of `
    }row ${cell.index}`
  );
  const nMore = cells.length - named.length;
  return nMore > 0
    ? `${named.join(", ")} and ${nMore} more`
    : listWithAnd(named);
}
