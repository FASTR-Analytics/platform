// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assert, assertNever } from "./assert.ts";
import { getFiscalYearCalendarYears } from "./period_units.ts";
import type { FiscalYearRule } from "./period_units.ts";
import { decodePeriod } from "./periods.ts";
import type { PeriodType } from "./periods.ts";
import { getLanguage } from "./translate.ts";
import type { Language } from "./translate.ts";

export type CalendarType =
  | "gregorian"
  | "ethiopian"
  | "ethiopian-to-gregorian"
  | "gregorian-fy-july";

// Widest first: "FY2025/26", "FY25/26", "25/26".
export type FiscalYearForm = "fy-full" | "fy-compact" | "fy-short";

// Under a fiscal-year rule a quarter or a year is a fiscal value, its year the
// named fiscal year and its quarter the fiscal quarter.
export function formatPeriod(
  v: number | string,
  periodType: PeriodType,
  calendar: CalendarType,
  fiscalYear?: FiscalYearRule,
): string {
  if (fiscalYear !== undefined) {
    assertFiscalValuesAllowed(periodType, calendar);
  }
  const formatYear = (year: number) =>
    fiscalYear === undefined
      ? String(year)
      : formatFiscalYear(year, fiscalYear, "fy-full", getLanguage());
  switch (periodType) {
    case "year-month": {
      const { year, subPeriod } = decodePeriod(v, "year-month");
      return formatPeriodComponent(subPeriod, "month", calendar) + " " +
        String(getDisplayYear(year, calendar));
    }
    case "year-quarter": {
      const { year, subPeriod } = decodePeriod(v, "year-quarter");
      return formatYear(year) + " / " +
        formatPeriodComponent(subPeriod, "quarter", calendar);
    }
    case "year":
      return formatYear(decodePeriod(v, "year").year);
    default:
      return assertNever(periodType);
  }
}

// The one writer of a fiscal year's label, so a period's label and a period
// axis's year never differ.
export function formatFiscalYear(
  namedYear: number,
  rule: FiscalYearRule,
  form: FiscalYearForm,
  language: Language,
): string {
  const { startYear, endYear } = getFiscalYearCalendarYears(namedYear, rule);
  const span = (start: string) => start + "/" + twoDigitYear(endYear);
  switch (form) {
    case "fy-full":
      return FY_PREFIX_BY_LANG[language] + span(String(startYear));
    case "fy-compact":
      return FY_PREFIX_BY_LANG[language] + span(twoDigitYear(startYear));
    case "fy-short":
      return span(twoDigitYear(startYear));
    default:
      return assertNever(form);
  }
}

export function assertFiscalValuesAllowed(
  periodType: PeriodType,
  calendar: CalendarType,
): void {
  assert(
    periodType !== "year-month",
    "A month is always a calendar month, so it is never a fiscal value",
  );
  assert(
    calendar !== "gregorian-fy-july",
    "The gregorian-fy-july calendar makes fiscal quarters of calendar ones, so it never draws fiscal values",
  );
}

// A month component is always a calendar month; a quarter component is the
// fiscal quarter under a rule.
export function formatPeriodComponent(
  v: number | string,
  component: "month" | "quarter",
  calendar: CalendarType,
): string {
  const n = Number(v);
  switch (component) {
    case "month":
      assert(
        Number.isInteger(n) && n >= 1 && n <= 12,
        `Month ${v} must be an integer from 1 to 12`,
      );
      return getMonthsThreeChars(calendar)[n - 1];
    case "quarter":
      assert(
        Number.isInteger(n) && n >= 1 && n <= 4,
        `Quarter ${v} must be an integer from 1 to 4`,
      );
      return QUARTER_PREFIX_BY_LANG[getLanguage()] + n;
    default:
      return assertNever(component);
  }
}

function twoDigitYear(year: number): string {
  return String(year).slice(-2);
}

const FY_PREFIX_BY_LANG: Record<Language, string> = {
  en: "FY",
  fr: "EF",
  pt: "AF",
  th: "FY",
};

const QUARTER_PREFIX_BY_LANG: Record<Language, string> = {
  en: "Q",
  fr: "T",
  pt: "T",
  th: "Q",
};

const MONTHS_THREE_CHARS_BY_LANG: Record<Language, string[]> = {
  en: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
  fr: [
    "Janv",
    "Févr",
    "Mars",
    "Avr",
    "Mai",
    "Juin",
    "Juil",
    "Août",
    "Sept",
    "Oct",
    "Nov",
    "Déc",
  ],
  pt: [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ],
  th: [
    "ม.ค.",
    "ก.พ.",
    "มี.ค.",
    "เม.ย.",
    "พ.ค.",
    "มิ.ย.",
    "ก.ค.",
    "ส.ค.",
    "ก.ย.",
    "ต.ค.",
    "พ.ย.",
    "ธ.ค.",
  ],
};

const ETHIOPIAN_MONTHS_THREE_CHARS = [
  "Mes",
  "Tik",
  "Hid",
  "Tah",
  "Tir",
  "Yek",
  "Meg",
  "Mia",
  "Gin",
  "Sen",
  "Ham",
  "Neh",
];

function getMonthsThreeChars(calendar: CalendarType): string[] {
  switch (calendar) {
    case "ethiopian":
      return ETHIOPIAN_MONTHS_THREE_CHARS;
    case "gregorian":
    case "ethiopian-to-gregorian":
    case "gregorian-fy-july":
      return MONTHS_THREE_CHARS_BY_LANG[getLanguage()];
    default:
      return assertNever(calendar);
  }
}

function getDisplayYear(year: number, calendar: CalendarType): number {
  switch (calendar) {
    case "ethiopian-to-gregorian":
      return year + 8;
    case "gregorian":
    case "ethiopian":
    case "gregorian-fy-july":
      return year;
    default:
      return assertNever(calendar);
  }
}
