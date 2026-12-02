// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type DataConfigField,
  type DataConfigIssue,
  getColumnNamedTwiceIssues,
  getColumnNotInRowsIssues,
  getDimensionFields,
  getNamesColumnNotPlacedIssues,
  getNoRowsIssues,
  getNotANumberIssues,
  getReadFields,
  getReadRowsCheck,
  getRowColumns,
  getTwoRowsOneValueIssues,
  type ReadRows,
  type ReadRowsCheck,
} from "./deps.ts";
import type { TableDataJson, TableJsonDataConfig } from "./types.ts";

export function getTableDataConfigIssues(
  data: TableDataJson,
): DataConfigIssue[] {
  return getTableReadRowsCheck(data).issues;
}

export function getTableReadRowsCheck(data: TableDataJson): ReadRowsCheck {
  const { jsonArray, jsonDataConfig } = data;
  return getReadRowsCheck(
    jsonArray,
    jsonDataConfig.unpivot,
    (read) => getTableIssues(read, jsonDataConfig),
  );
}

// A table's cells show text as it is, so only its n column is read as
// numbers.
function getTableIssues(
  read: ReadRows,
  config: TableJsonDataConfig,
): DataConfigIssue[] {
  const dimensionProps = {
    colProp: config.colProp,
    rowProp: config.rowProp,
    colGroupProp: config.colGroupProp,
    rowGroupProp: config.rowGroupProp,
  };
  const dimensionFields = getDimensionFields(dimensionProps);
  const dimensionNamedTwice = getColumnNamedTwiceIssues(dimensionFields);
  const namesColumnNotPlaced = getNamesColumnNotPlacedIssues(
    read.unpivot,
    dimensionProps,
  );
  const configIssues = [...dimensionNamedTwice, ...namesColumnNotPlaced];
  const { rows } = read;
  if (rows.length === 0) {
    return [...getNoRowsIssues(rows), ...configIssues];
  }
  const columns = getRowColumns(rows.map(({ row }) => row));
  const held = new Set(columns);
  const valueField: DataConfigField = {
    path: ["valueProp"],
    column: config.valueProp,
  };
  const nFields: DataConfigField[] = config.nProp === undefined
    ? []
    : [{ path: ["nProp"], column: config.nProp }];
  const namedFields = [...dimensionFields, valueField, ...nFields];
  const twoRowsOneValue =
    dimensionFields.every((field) => held.has(field.column)) &&
      dimensionNamedTwice.length === 0
      ? getTwoRowsOneValueIssues(
        rows,
        dimensionFields,
        new Set(namedFields.map((field) => field.column)),
        undefined,
        namesColumnNotPlaced.length === 0,
      )
      : [];
  return [
    ...configIssues,
    ...getColumnNotInRowsIssues(namedFields, columns),
    ...getReadFields(nFields, held).flatMap((field) =>
      getNotANumberIssues(read, field)
    ),
    ...twoRowsOneValue,
  ];
}
