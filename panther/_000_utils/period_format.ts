// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "./assert.ts";
import { decodePeriod } from "./periods.ts";
import type { PeriodType } from "./periods.ts";
import { getLanguage } from "./translate.ts";
import type { Language } from "./translate.ts";

export type CalendarType =
  | "gregorian"
  | "ethiopian"
  | "ethiopian-to-gregorian"
  | "gregorian-fy-july";

export function formatPeriod(
  v: number | string,
  periodType: PeriodType,
  calendar: CalendarType,
): string {
  switch (periodType) {
    case "year-month": {
      const { year, subPeriod } = decodePeriod(v, "year-month");
      const month = getMonthsThreeChars(calendar)[subPeriod - 1] ?? "???";
      return month + " " + String(getDisplayYear(year, calendar));
    }
    case "year-quarter": {
      const { year, subPeriod } = decodePeriod(v, "year-quarter");
      const prefix = QUARTER_PREFIX_BY_LANG[getLanguage()];
      return String(year) + " / " + prefix + subPeriod;
    }
    case "year":
      return String(v);
    default:
      return assertNever(periodType);
  }
}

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
