// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assert, assertNever } from "./assert.ts";

export type PeriodType = "year-month" | "year-quarter" | "year";

export type DecodedPeriod = {
  year: number;
  // 1-based index within the year: month (1-12) for year-month,
  // quarter (1-4) for year-quarter, 0 for year.
  subPeriod: number;
};

export const MIN_PERIOD_YEAR = 1900;
export const MAX_PERIOD_YEAR = 2100;

// Every reader decodes a period here, numerically, because string slicing
// mis-parses a value of an unexpected length.
export function decodePeriod(
  v: number | string,
  periodType: PeriodType,
): DecodedPeriod {
  const n = typeof v === "number" ? v : Number(v);
  switch (periodType) {
    case "year-month":
      return { year: Math.floor(n / 100), subPeriod: n % 100 };
    case "year-quarter":
      return { year: Math.floor(n / 10), subPeriod: n % 10 };
    case "year":
      return { year: n, subPeriod: 0 };
    default:
      return assertNever(periodType);
  }
}

export function getTimeFromPeriodId(
  v: number | string,
  periodType: PeriodType,
): number {
  const str = String(v);
  switch (periodType) {
    case "year-month": {
      const { year: y, subPeriod: m } = decodePeriod(v, "year-month");
      assertYearInRange(y, str);
      assert(!isNaN(m), `Invalid month in period ID "${str}"`);
      assert(
        m >= 1 && m <= 12,
        `Month ${m} in period ID "${str}" must be between 1 and 12`,
      );
      const yearsSinceMin = y - MIN_PERIOD_YEAR;
      const monthsSinceJan = m - 1;
      return yearsSinceMin * 12 + monthsSinceJan;
    }
    case "year-quarter": {
      const { year: y, subPeriod: q } = decodePeriod(v, "year-quarter");
      assertYearInRange(y, str);
      assert(!isNaN(q), `Invalid quarter in period ID "${str}"`);
      assert(
        q >= 1 && q <= 4,
        `Quarter ${q} in period ID "${str}" must be between 1 and 4`,
      );
      const yearsSinceMin = y - MIN_PERIOD_YEAR;
      const quartersSinceQ1 = q - 1;
      return yearsSinceMin * 4 + quartersSinceQ1;
    }
    case "year": {
      const { year: y } = decodePeriod(v, "year");
      assertYearInRange(y, str);
      const yearsSinceMin = y - MIN_PERIOD_YEAR;
      return yearsSinceMin;
    }
    default:
      return assertNever(periodType);
  }
}

export function getPeriodIdFromTime(v: number, periodType: PeriodType): number {
  switch (periodType) {
    case "year-month": {
      const yearsSinceMin = Math.floor(v / 12);
      const monthsSinceJan = v % 12;
      const m = monthsSinceJan + 1;
      const y = yearsSinceMin + MIN_PERIOD_YEAR;
      return y * 100 + m;
    }
    case "year-quarter": {
      const yearsSinceMin = Math.floor(v / 4);
      const quartersSinceQ1 = v % 4;
      const q = quartersSinceQ1 + 1;
      const y = yearsSinceMin + MIN_PERIOD_YEAR;
      return y * 10 + q;
    }
    case "year": {
      const yearsSinceMin = v;
      const y = yearsSinceMin + MIN_PERIOD_YEAR;
      return y;
    }
    default:
      return assertNever(periodType);
  }
}

// Period values are self-identifying by magnitude once quarter_id is YYYYQ:
//   year       YYYY    1900 to 2100
//   quarter_id YYYYQ   19001 to 21004
//   period_id  YYYYMM  190001 to 210012
// These ranges are disjoint, so a single value maps to at most one PeriodType.

export function isYear(v: number | string): boolean {
  const n = periodValueToInt(v);
  if (n === undefined) {
    return false;
  }
  return n >= MIN_PERIOD_YEAR && n <= MAX_PERIOD_YEAR;
}

export function isQuarterId(v: number | string): boolean {
  const n = periodValueToInt(v);
  if (n === undefined) {
    return false;
  }
  const y = Math.floor(n / 10);
  const q = n % 10;
  return y >= MIN_PERIOD_YEAR &&
    y <= MAX_PERIOD_YEAR &&
    q >= 1 && q <= 4;
}

export function isPeriodId(v: number | string): boolean {
  const n = periodValueToInt(v);
  if (n === undefined) {
    return false;
  }
  const y = Math.floor(n / 100);
  const m = n % 100;
  return y >= MIN_PERIOD_YEAR &&
    y <= MAX_PERIOD_YEAR &&
    m >= 1 && m <= 12;
}

export function getPeriodTypeFromValue(
  v: number | string,
): PeriodType | undefined {
  if (isYear(v)) {
    return "year";
  }
  if (isQuarterId(v)) {
    return "year-quarter";
  }
  if (isPeriodId(v)) {
    return "year-month";
  }
  return undefined;
}

function assertYearInRange(y: number, periodId: string): void {
  assert(!isNaN(y), `Invalid year in period ID "${periodId}"`);
  assert(
    y >= MIN_PERIOD_YEAR && y <= MAX_PERIOD_YEAR,
    `Year ${y} in period ID "${periodId}" is outside valid range ${MIN_PERIOD_YEAR}-${MAX_PERIOD_YEAR}`,
  );
}

// Strings are coerced only if canonical decimal (no leading zeros, sign,
// whitespace, decimal point, or exponent) so length stays in step with
// magnitude.
function periodValueToInt(v: number | string): number | undefined {
  if (typeof v === "number") {
    return Number.isInteger(v) ? v : undefined;
  }
  if (!/^[1-9]\d*$/.test(v)) {
    return undefined;
  }
  return Number(v);
}
