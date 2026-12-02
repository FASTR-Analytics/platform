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
import type { ScatterDataJson, ScatterJsonDataConfig } from "./types.ts";

export function getScatterDataConfigIssues(
  data: ScatterDataJson,
): DataConfigIssue[] {
  return getScatterReadRowsCheck(data).issues;
}

export function getScatterReadRowsCheck(data: ScatterDataJson): ReadRowsCheck {
  const { jsonArray, jsonDataConfig } = data;
  return getReadRowsCheck(
    jsonArray,
    jsonDataConfig.unpivot,
    (read) => getScatterIssues(read, jsonDataConfig),
  );
}

function getScatterIssues(
  read: ReadRows,
  config: ScatterJsonDataConfig,
): DataConfigIssue[] {
  const dimensionProps = {
    indicatorProp: config.indicatorProp,
    seriesProp: config.seriesProp,
    laneProp: config.laneProp,
    tierProp: config.tierProp,
    paneProp: config.paneProp,
  };
  const dimensionFields = getDimensionFields(dimensionProps);
  const valueFields: DataConfigField[] = [
    { path: ["xValueProp"], column: config.xValueProp },
    { path: ["yValueProp"], column: config.yValueProp },
  ];
  const dimensionNamedTwice = getColumnNamedTwiceIssues(dimensionFields);
  const namesColumnNotPlaced = getNamesColumnNotPlacedIssues(
    read.unpivot,
    dimensionProps,
  );
  const { rows } = read;
  const issues = [
    ...getNoRowsIssues(rows),
    ...dimensionNamedTwice,
    ...namesColumnNotPlaced,
  ];
  if (rows.length === 0) {
    return issues;
  }
  const columns = getRowColumns(rows.map(({ row }) => row));
  const held = new Set(columns);
  issues.push(
    ...getColumnNotInRowsIssues([...dimensionFields, ...valueFields], columns),
  );
  for (const field of getReadFields(valueFields, held)) {
    issues.push(...getNotANumberIssues(read, field));
  }
  const canKeyRows = dimensionNamedTwice.length === 0 &&
    dimensionFields.every((field) => held.has(field.column));
  if (canKeyRows) {
    issues.push(
      ...getTwoRowsOneValueIssues(
        rows,
        dimensionFields,
        new Set([...valueFields, ...dimensionFields].map((f) => f.column)),
        undefined,
        namesColumnNotPlaced.length === 0,
      ),
    );
  }
  return issues;
}
