// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type DataConfigField,
  type DataConfigIssue,
  getNegativeValueIssues,
  getNoRowsIssues,
  getReadRowsCheck,
  getRowColumns,
  getValuePropDataConfigIssues,
  type ReadRows,
  type ReadRowsCheck,
} from "./deps.ts";
import type { PieDataJson, PieJsonDataConfig } from "./types.ts";

export function getPieDataConfigIssues(data: PieDataJson): DataConfigIssue[] {
  return getPieReadRowsCheck(data).issues;
}

export function getPieReadRowsCheck(data: PieDataJson): ReadRowsCheck {
  const { jsonArray, jsonDataConfig } = data;
  return getReadRowsCheck(
    jsonArray,
    jsonDataConfig.unpivot,
    (read) => getPieIssues(read, jsonDataConfig),
  );
}

function getPieIssues(
  read: ReadRows,
  config: PieJsonDataConfig,
): DataConfigIssue[] {
  const valueField: DataConfigField = {
    path: ["valueProp"],
    column: config.valueProp,
  };
  const held = getRowColumns(read.rows.map(({ row }) => row));
  return [
    ...getNoRowsIssues(read.rows),
    ...getValuePropDataConfigIssues(
      read,
      {
        valueProp: config.valueProp,
        dimensionProps: {
          seriesProp: config.seriesProp,
          indicatorProp: config.indicatorProp,
          paneProp: config.paneProp,
          tierProp: config.tierProp,
          laneProp: config.laneProp,
        },
      },
      () => true,
    ),
    ...(held.includes(config.valueProp)
      ? getNegativeValueIssues(read, valueField)
      : []),
  ];
}
