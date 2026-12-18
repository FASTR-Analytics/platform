// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type DataConfigField,
  type DataConfigIssue,
  type FiscalYearRule,
  getEveryRowBlankIssues,
  getEverySeriesOnSecondValueAxisIssues,
  getFromNotAPeriodIssues,
  getNoRowsIssues,
  getNotAPeriodIssues,
  getReadRowsCheck,
  getRowColumns,
  getValuePropDataConfigIssues,
  isBlankValue,
  isFiscalYearStartMonth,
  isPeriodCell,
  type JsonArrayRow,
  type ReadRows,
  type ReadRowsCheck,
} from "./deps.ts";
import type { TimeseriesDataJson, TimeseriesJsonDataConfig } from "./types.ts";

// A row with a blank period has no position on the time axis.
export function hasBlankPeriod(row: JsonArrayRow, periodProp: string): boolean {
  return isBlankValue(row[periodProp]);
}

export function getTimeseriesDataConfigIssues(
  data: TimeseriesDataJson,
): DataConfigIssue[] {
  return getTimeseriesReadRowsCheck(data).issues;
}

export function getTimeseriesReadRowsCheck(
  data: TimeseriesDataJson,
): ReadRowsCheck {
  const { jsonArray, jsonDataConfig } = data;
  return getReadRowsCheck(
    jsonArray,
    jsonDataConfig.unpivot,
    (read) => getTimeseriesIssues(read, jsonDataConfig),
  );
}

function getTimeseriesIssues(
  read: ReadRows,
  config: TimeseriesJsonDataConfig,
): DataConfigIssue[] {
  const { periodProp, periodType } = config;
  const { rows, unpivot } = read;
  const periodField: DataConfigField = {
    path: ["periodProp"],
    column: periodProp,
  };
  const periodIssues = unpivot?.namesTo === periodProp
    ? getFromNotAPeriodIssues(unpivot, periodType)
    : getRowColumns(rows.map(({ row }) => row)).includes(periodProp)
    ? [
      ...getNotAPeriodIssues(read, periodField, periodType),
      ...getEveryRowBlankIssues(
        rows,
        (row) => hasBlankPeriod(row, periodProp),
        periodField,
        "period",
      ),
    ]
    : [];
  return [
    ...getNoRowsIssues(rows),
    ...getValuePropDataConfigIssues(
      read,
      {
        valueProp: config.valueProp,
        dimensionProps: {
          periodProp,
          seriesProp: config.seriesProp,
          laneProp: config.laneProp,
          tierProp: config.tierProp,
          paneProp: config.paneProp,
        },
        uncertainty: config.uncertainty,
      },
      (row) => isPeriodCell(row[periodProp], periodType),
    ),
    ...periodIssues,
    ...getFiscalYearOnMonthIssues(config),
    ...getNotAFiscalStartMonthIssues(config.fiscalYear),
    ...getEverySeriesOnSecondValueAxisIssues(
      rows.filter(({ row }) => !hasBlankPeriod(row, periodProp)),
      config.seriesProp,
      config.secondValueAxis,
    ),
  ];
}

function getFiscalYearOnMonthIssues(
  config: TimeseriesJsonDataConfig,
): DataConfigIssue[] {
  return config.fiscalYear !== undefined && config.periodType === "year-month"
    ? [{
      code: "fiscal-year-on-month",
      path: ["fiscalYear"],
      message:
        `fiscalYear says the periods are fiscal values, and periodType is "year-month": a month is always a calendar month, never a fiscal value.`,
    }]
    : [];
}

function getNotAFiscalStartMonthIssues(
  fiscalYear: FiscalYearRule | undefined,
): DataConfigIssue[] {
  return fiscalYear === undefined ||
      isFiscalYearStartMonth(fiscalYear.startMonth)
    ? []
    : [{
      code: "not-a-fiscal-start-month",
      path: ["fiscalYear", "startMonth"],
      message:
        `fiscalYear.startMonth is ${fiscalYear.startMonth}, which is not a whole number from 2 to 12: a fiscal year starting in January is a calendar year, which takes no fiscalYear.`,
    }];
}
