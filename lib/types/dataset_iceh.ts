// ============================================================================
// ICEH Data Types
// ============================================================================

import type { CsvOptions } from "@timroberton/panther";
import type { IcehStrat } from "./iceh_strats.ts";

export type IcehIndicator = {
  indicatorCode: string;
  indicatorName: string;
  category: string;
  numerator: string;
  denominator: string;
  sortOrder: number;
};

export type IcehDataRow = {
  indicatorCode: string;
  year: number;
  source: string;
  strat: IcehStrat;
  level: string;
  estimate: number | null;
  standardError: number | null;
  sampleSize: number | null;
};

export type IcehDataDetail = {
  indicators: number;
  dataRows: number;
  years: number[];
};

export type IcehDisplayData = {
  indicators: IcehIndicator[];
  dataRows: IcehDataRow[];
};

export function icehIndicatorsCsvTable(
  indicators: IcehIndicator[],
): CsvOptions<string> {
  return {
    colHeaders: [
      "iceh_indicator",
      "indicator_name",
      "category",
      "numerator",
      "denominator",
    ],
    aoa: indicators.map((indicator) => [
      indicator.indicatorCode,
      indicator.indicatorName,
      indicator.category,
      indicator.numerator,
      indicator.denominator,
    ]),
  };
}

export function icehDataCsvTable(rows: IcehDataRow[]): CsvOptions<string> {
  return {
    colHeaders: [
      "iceh_indicator",
      "year",
      "source",
      "strat",
      "level",
      "estimate",
      "standard_error",
      "sample_size",
    ],
    aoa: rows.map((row) => [
      row.indicatorCode,
      String(row.year),
      row.source,
      row.strat,
      row.level,
      numberCell(row.estimate),
      numberCell(row.standardError),
      numberCell(row.sampleSize),
    ]),
  };
}

function numberCell(value: number | null): string {
  return value === null ? "" : String(value);
}
