// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { JsonArray, JsonArrayRow } from "./deps.ts";
import {
  assertNoDataConfigIssues,
  DataConfigError,
  type DataConfigIssue,
  getUnpivotIssues,
  type IndexedRow,
  indexRows,
} from "./data_config_issues.ts";

export type UnpivotConfig = {
  from: string[];
  namesTo: string;
  valuesTo: string;
  // Keyed by companion column, then by from column, so a made column's name
  // is written once and each key under it is checked against from.
  companions?: Record<string, Record<string, string>>;
};

// The rows a figure's props name columns of: its given rows, or the rows its
// unpivot makes, each with its given row's index.
export type ReadRows = {
  rows: IndexedRow[];
  unpivot: UnpivotConfig | undefined;
};

// A figure's issues against its read rows, beside the read rows. Where the
// unpivot has an issue its made rows cannot be read, so there are no read
// rows and the issues are the unpivot's alone.
export type ReadRowsCheck = {
  issues: DataConfigIssue[];
  read: ReadRows | undefined;
};

// A made row is defined only for an unpivot its rules pass: a made column
// named as a carried column would put two cells under one name.
export function unpivotRows(
  jsonArray: JsonArray,
  unpivot: UnpivotConfig,
): JsonArray {
  assertNoDataConfigIssues(getUnpivotIssues(jsonArray, unpivot));
  return unpivotIndexedRows(indexRows(jsonArray), unpivot).map(({ row }) =>
    row
  );
}

// Each made row keeps its given row's index, so a message names the row its
// author wrote.
export function unpivotIndexedRows(
  rows: IndexedRow[],
  unpivot: UnpivotConfig,
): IndexedRow[] {
  const companions = Object.entries(unpivot.companions ?? {}).map((
    [companionColumn, byFrom],
  ) => ({ companionColumn, byFrom: new Map(Object.entries(byFrom)) }));
  const notCarried = new Set([
    ...unpivot.from,
    ...companions.flatMap(({ byFrom }) => [...byFrom.values()]),
  ]);
  const fills = unpivot.from.map((fromColumn) => ({
    fromColumn,
    sources: [
      { madeColumn: unpivot.valuesTo, givenColumn: fromColumn },
      ...companions.flatMap(({ companionColumn, byFrom }) => {
        const givenColumn = byFrom.get(fromColumn);
        return givenColumn === undefined
          ? []
          : [{ madeColumn: companionColumn, givenColumn }];
      }),
    ],
  }));
  return rows.flatMap(({ index, row }) => {
    const carried = Object.fromEntries(
      Object.entries(row).filter(([column]) => !notCarried.has(column)),
    );
    return fills.map(({ fromColumn, sources }) => {
      const made: JsonArrayRow = {
        ...carried,
        [unpivot.namesTo]: fromColumn,
      };
      for (const { madeColumn, givenColumn } of sources) {
        made[madeColumn] = row[givenColumn];
      }
      return { index, row: made };
    });
  });
}

// The unpivot runs once, so a transform's check and its fill read the same
// made rows.
export function getReadRowsCheck(
  jsonArray: JsonArray,
  unpivot: UnpivotConfig | undefined,
  getIssues: (read: ReadRows) => DataConfigIssue[],
): ReadRowsCheck {
  const unpivotIssues = unpivot === undefined
    ? []
    : getUnpivotIssues(jsonArray, unpivot);
  if (unpivotIssues.length > 0) {
    return { issues: unpivotIssues, read: undefined };
  }
  const given = indexRows(jsonArray);
  const read: ReadRows = {
    rows: unpivot === undefined ? given : unpivotIndexedRows(given, unpivot),
    unpivot,
  };
  return { issues: getIssues(read), read };
}

export function getReadRowsOrThrow(check: ReadRowsCheck): ReadRows {
  if (check.read === undefined || check.issues.length > 0) {
    throw new DataConfigError(check.issues);
  }
  return check.read;
}
