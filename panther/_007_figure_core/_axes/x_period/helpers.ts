// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  decodePeriod,
  formatFiscalYear,
  formatPeriodComponent,
  getFiscalQuarter,
  getFiscalYear,
  getLanguage,
} from "../../deps.ts";
import type {
  CalendarType,
  FiscalYearRule,
  MergedXPeriodAxisStyle,
  PeriodType,
} from "../../deps.ts";

export type SmallPeriodType = Exclude<PeriodType, "year">;

// The FY calendar is a pure relabeling of quarter ids: July already falls on a
// calendar-quarter boundary, so calendar Q3 is fiscal Q1. It applies to
// year-quarter axes only — year-month and year fall through to gregorian.
const _FY_JULY: FiscalYearRule = { startMonth: 7, namedBy: "start" };
const _FY_JULY_START_QUARTER = 3;

export function isFiscalYearQuarterAxis(
  periodType: PeriodType,
  calendar: CalendarType,
): boolean {
  return calendar === "gregorian-fy-july" && periodType === "year-quarter";
}

// How a period axis writes a year label: the year it names, and whether it is
// the first label the row draws.
export type YearLabelForm = (year: number, firstDrawn: boolean) => string;

// A period axis's year forms, in the order it tries them. A Gregorian year is
// written in four digits, then anchored: the first label drawn and a year at a
// century whole, so the years shortened after it read from it:
//   2019 2020 2021  ->  2019 20 21  (1999 2000 01 at a century)
// A fiscal year is always compact, FY25/26, whatever the room, so only the
// interval thins its labels. It is written by the one writer of a fiscal
// year's label, under the rule of the axis's fiscal values or, on a
// gregorian-fy-july quarter axis, July's.
export function getYearLabelForms(
  periodType: PeriodType,
  calendar: CalendarType,
  fiscalYear: FiscalYearRule | undefined,
): YearLabelForm[] {
  const rule = fiscalYear ??
    (isFiscalYearQuarterAxis(periodType, calendar) ? _FY_JULY : undefined);
  if (rule === undefined) {
    return [
      (year) => String(year),
      (year, firstDrawn) =>
        firstDrawn || year % 100 === 0 ? String(year) : String(year).slice(-2),
    ];
  }
  return [(year) => formatFiscalYear(year, rule, "fy-compact", getLanguage())];
}

// The number of the year a period falls in on its axis: its calendar year, a
// fiscal value's named fiscal year, or on a gregorian-fy-july quarter axis the
// July fiscal year its calendar quarter falls in.
export function yearNumberOf(
  v: number | string,
  periodType: PeriodType,
  calendar: CalendarType,
): number {
  return isFiscalYearQuarterAxis(periodType, calendar)
    ? getFiscalYear(v, "year-quarter", _FY_JULY)
    : decodePeriod(v, periodType).year;
}

export function getSmallPeriodLabel(
  v: number | string,
  periodType: SmallPeriodType,
  calendar: CalendarType,
): string {
  if (periodType === "year-month") {
    const { subPeriod } = decodePeriod(v, "year-month");
    return formatPeriodComponent(subPeriod, "month", calendar);
  }
  const q = calendar === "gregorian-fy-july"
    ? getFiscalQuarter(v, "year-quarter", _FY_JULY)
    : decodePeriod(v, "year-quarter").subPeriod;
  return formatPeriodComponent(q, "quarter", calendar);
}

// A period's place in its year, from 0 at the year's first period: its stored
// month or quarter 1, which is a calendar's own first month and a fiscal
// value's first quarter, or calendar Q3 on a gregorian-fy-july quarter axis.
export function periodIndexInYear(
  v: number | string,
  periodType: PeriodType,
  calendar: CalendarType,
): number {
  if (periodType === "year-month") {
    return decodePeriod(v, "year-month").subPeriod - 1;
  }
  if (periodType === "year-quarter") {
    const startQuarter = isFiscalYearQuarterAxis(periodType, calendar)
      ? _FY_JULY_START_QUARTER
      : 1;
    return (decodePeriod(v, "year-quarter").subPeriod - startQuarter + 4) % 4;
  }
  return 0;
}

// The least space between two neighbouring tick labels of one row, in ems of
// the tick label font so it scales with the figure like everything else on
// the axis.
const _MIN_GAP_BETWEEN_TICK_LABELS_EM = 0.6;

// The least space between two neighbouring months or quarters where the axis
// chooses their step, wider than the gap between other tick labels: on a long
// series a row that only just keeps that gap, "Jan Jul" under every year, reads
// worse than the years alone, and a wide enough axis still labels its months.
const _MIN_GAP_BETWEEN_SMALL_PERIOD_LABELS_EM = 2;

export function getMinGapBetweenTickLabels(
  axisStyle: MergedXPeriodAxisStyle,
): number {
  return inTickLabelEms(_MIN_GAP_BETWEEN_TICK_LABELS_EM, axisStyle);
}

export function getMinGapBetweenSmallPeriodLabels(
  axisStyle: MergedXPeriodAxisStyle,
): number {
  return inTickLabelEms(_MIN_GAP_BETWEEN_SMALL_PERIOD_LABELS_EM, axisStyle);
}

function inTickLabelEms(
  ems: number,
  axisStyle: MergedXPeriodAxisStyle,
): number {
  return ems * axisStyle.text.xPeriodAxisTickLabels.fontSize;
}

// How many periods apart a month's or a quarter's labels may stand, least
// first: each divides its year, so a step's labels stand at the same places in
// every year.
const _SMALL_PERIOD_STEPS: Record<SmallPeriodType, number[]> = {
  "year-month": [1, 3, 6],
  "year-quarter": [1, 2],
};

export function getSmallPeriodSteps(periodType: SmallPeriodType): number[] {
  return _SMALL_PERIOD_STEPS[periodType];
}

// How many years apart a period axis's labelled years may stand, least first:
// the least its style asks for, then each of these above it. A labelled year
// is one whose number is a multiple of the interval, so every interval labels
// the same years on every axis.
const _YEAR_LABEL_INTERVALS = [1, 2, 5, 10, 20, 50, 100];

export function getYearLabelIntervals(
  axisStyle: MergedXPeriodAxisStyle,
): number[] {
  const least = Math.max(1, axisStyle.minYearLabelInterval);
  return [
    least,
    ..._YEAR_LABEL_INTERVALS.filter((interval) => interval > least),
  ];
}
