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
  FiscalYearForm,
  FiscalYearRule,
  MergedXPeriodAxisStyle,
  PeriodType,
  RenderContext,
} from "../../deps.ts";
import type { PeriodAxisType } from "./types.ts";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//                        Fiscal Year (July-June)                             //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

// The FY calendar is a pure relabeling of quarter ids: July already falls on a
// calendar-quarter boundary, so calendar Q3 is fiscal Q1. It applies to
// year-quarter axes only — year-month and year fall through to gregorian.

const _FY_JULY: FiscalYearRule = { startMonth: 7, namedBy: "start" };
const _FY_JULY_START_QUARTER = 3;

// The fiscal year a fiscal form's exemplar names (FY2025/26 under July), so
// the width budget always tracks the real label format.
const _FY_EXEMPLAR_NAMED_YEAR = 2025;

const _YEAR_EXEMPLAR_FOUR_DIGIT = "2022";
const _YEAR_EXEMPLAR_TWO_DIGIT = "22";

export function isFiscalYearQuarterAxis(
  periodType: PeriodType,
  calendar: CalendarType,
): boolean {
  return calendar === "gregorian-fy-july" && periodType === "year-quarter";
}

// The large-label fallback ladder. A form, with the axis's period type and the
// rule its periods are fiscal values under, determines both what the label
// says and how the period is decoded, so rendering needs nothing else.
//   gregorian:     2022        -> 22
//   fiscal years:  FY2025/26   -> FY25/26   -> 25/26
export type LargeLabelForm = "year-four" | "year-two" | FiscalYearForm;

export function getLargeLabelForms(
  periodType: PeriodType,
  calendar: CalendarType,
  fiscalYear: FiscalYearRule | undefined,
): LargeLabelForm[] {
  if (
    fiscalYear !== undefined || isFiscalYearQuarterAxis(periodType, calendar)
  ) {
    return ["fy-full", "fy-compact", "fy-short"];
  }
  return ["year-four", "year-two"];
}

// The exemplar a form's width budget is measured against. Fiscal forms go
// through the one writer of a fiscal year's label, under the rule of the
// axis's fiscal values or, on a gregorian-fy-july axis, July's, so the
// localized prefix is never out of step.
export function getLargeLabelExemplar(
  form: LargeLabelForm,
  fiscalYear: FiscalYearRule | undefined,
): string {
  if (form === "year-four") {
    return _YEAR_EXEMPLAR_FOUR_DIGIT;
  }
  if (form === "year-two") {
    return _YEAR_EXEMPLAR_TWO_DIGIT;
  }
  return formatFiscalYear(
    _FY_EXEMPLAR_NAMED_YEAR,
    fiscalYear ?? _FY_JULY,
    form,
    getLanguage(),
  );
}

export function getSmallPeriodLabelIfAny(
  v: number | string,
  periodAxisType: PeriodAxisType,
  calendar: CalendarType,
): string | undefined {
  if (periodAxisType === "month-three-year") {
    const { subPeriod } = decodePeriod(v, "year-month");
    return formatPeriodComponent(subPeriod, "month", calendar);
  }
  if (periodAxisType === "quarter-two-year") {
    const q = calendar === "gregorian-fy-july"
      ? getFiscalQuarter(v, "year-quarter", _FY_JULY)
      : decodePeriod(v, "year-quarter").subPeriod;
    return formatPeriodComponent(q, "quarter", calendar);
  }
  if (periodAxisType === "year-side") {
    return undefined;
  }
  if (periodAxisType === "year-centered") {
    return String(v).slice(0, 4);
  }
  throw new Error("Should not be possible");
}

// A fiscal value holds its fiscal year, and a gregorian-fy-july quarter falls
// in the July fiscal year of its calendar quarter.
export function getLargePeriodLabel(
  v: number | string,
  form: LargeLabelForm,
  periodType: PeriodType,
  fiscalYear: FiscalYearRule | undefined,
): string {
  if (form === "year-four") {
    return String(v).slice(0, 4);
  }
  if (form === "year-two") {
    return String(v).slice(2, 4);
  }
  return fiscalYear === undefined
    ? formatFiscalYear(
      getFiscalYear(v, "year-quarter", _FY_JULY),
      _FY_JULY,
      form,
      getLanguage(),
    )
    : formatFiscalYear(
      decodePeriod(v, periodType).year,
      fiscalYear,
      form,
      getLanguage(),
    );
}

export function isLargePeriod(
  v: number | string,
  periodType: PeriodType,
  calendar: CalendarType,
): boolean {
  if (periodType === "year-month") {
    return decodePeriod(v, "year-month").subPeriod === 1;
  }
  if (periodType === "year-quarter") {
    const startQuarter = isFiscalYearQuarterAxis(periodType, calendar)
      ? _FY_JULY_START_QUARTER
      : 1;
    return decodePeriod(v, "year-quarter").subPeriod === startQuarter;
  }
  return true;
}

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//                         Get Period Axis Info                               //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

type PeriodAxisInfo = {
  periodAxisType: PeriodAxisType;
  periodAxisSmallTickH: number | "none";
  maxTickH: number;
};

// Air kept between neighbouring year labels, between a small label and its
// bounding ticks, and between a boundary tick and the year label that starts
// at it. In ems of the tick-label font so it scales with the figure like
// everything else on the axis.
const _LABEL_GAP_EM = 0.6;

export function getLabelGap(axisStyle: MergedXPeriodAxisStyle): number {
  return _LABEL_GAP_EM * axisStyle.text.xPeriodAxisTickLabels.fontSize;
}

export function getPeriodAxisInfo(
  rc: RenderContext,
  periodType: PeriodType,
  axisStyle: MergedXPeriodAxisStyle,
  slotExtent: number,
): PeriodAxisInfo {
  const labelGap = getLabelGap(axisStyle);
  const smallLabelH = rc
    .mText(
      "Jan",
      axisStyle.text.xPeriodAxisTickLabels,
      Number.POSITIVE_INFINITY,
    )
    .dims.h();
  const largeLabelH = rc
    .mText(
      "2022",
      axisStyle.text.xPeriodAxisTickLabels,
      Number.POSITIVE_INFINITY,
    )
    .dims.h();

  ////////////////
  //            //
  //    Month   //
  //            //
  ////////////////

  if (periodType === "year-month") {
    if (
      getWidestComponentLabelW(rc, axisStyle, "month") + labelGap < slotExtent
    ) {
      const periodAxisSmallTickH = axisStyle.periodLabelSmallTopPadding +
        smallLabelH;
      const maxTickH = periodAxisSmallTickH +
        axisStyle.periodLabelLargeTopPadding +
        largeLabelH;
      return {
        periodAxisType: "month-three-year",
        periodAxisSmallTickH,
        maxTickH,
      };
    }
    const periodAxisSmallTickH = "none";
    const maxTickH = axisStyle.periodLabelLargeTopPadding + largeLabelH;
    return {
      periodAxisType: "year-side",
      periodAxisSmallTickH,
      maxTickH,
    };
  }

  ///////////////////
  //               //
  //    Quarter    //
  //               //
  ///////////////////

  if (periodType === "year-quarter") {
    if (
      getWidestComponentLabelW(rc, axisStyle, "quarter") + labelGap <
        slotExtent
    ) {
      const periodAxisSmallTickH = axisStyle.periodLabelSmallTopPadding +
        smallLabelH;
      const maxTickH = periodAxisSmallTickH +
        axisStyle.periodLabelLargeTopPadding +
        largeLabelH;
      return {
        periodAxisType: "quarter-two-year",
        periodAxisSmallTickH,
        maxTickH,
      };
    }
    const periodAxisSmallTickH = "none";
    const maxTickH = axisStyle.periodLabelLargeTopPadding + largeLabelH;
    return {
      periodAxisType: "year-side",
      periodAxisSmallTickH,
      maxTickH,
    };
  }

  ////////////////
  //            //
  //    Year    //
  //            //
  ////////////////

  if (periodType === "year") {
    if (axisStyle.forceSideTicksWhenYear) {
      const periodAxisSmallTickH = "none";
      const maxTickH = axisStyle.periodLabelLargeTopPadding + largeLabelH;
      return {
        periodAxisType: "year-side",
        periodAxisSmallTickH,
        maxTickH,
      };
    }
    const periodAxisSmallTickH = axisStyle.tickLength;
    // Always need space for labels, even if only showing every Nth
    const maxTickH = periodAxisSmallTickH +
      axisStyle.periodLabelSmallTopPadding +
      smallLabelH;
    return {
      periodAxisType: "year-centered",
      periodAxisSmallTickH,
      maxTickH,
    };
  }
  throw new Error("Should not be possible");
}

function getWidestComponentLabelW(
  rc: RenderContext,
  axisStyle: MergedXPeriodAxisStyle,
  component: "month" | "quarter",
): number {
  const n = component === "month" ? 12 : 4;
  return Math.max(
    ...Array.from({ length: n }, (_, i) =>
      rc.mText(
        formatPeriodComponent(i + 1, component, axisStyle.calendar),
        axisStyle.text.xPeriodAxisTickLabels,
        Number.POSITIVE_INFINITY,
      ).dims.w()),
  );
}

// Year-label density and placement (non-year-centered rungs). A year label
// starts labelGap to the right of its boundary tick, so the room a span offers
// a label is its width minus the tick stroke and that inset.
//
// Two independent decisions, both sized against the label ladder:
//   - skip interval N: label every Nth year, so adjacent labels keep
//     labelGap of air between them (left-to-left distance N*bandW must clear
//     label width + gap).
//   - boundary ticks: a full-height tick at EVERY year start whenever the
//     shortest label physically fits inside one year. Only when it does not do
//     we fall back to widening the labelled span to N years, which is the one
//     case where a year boundary tick is dropped.

const _SKIP_INTERVALS = [1, 2, 5, 10, 20, 50, 100];

export function calculateYearSkipInterval(
  widthPerYear: number,
  shortestFormW: number,
  labelGap: number,
): number {
  const minWidthNeeded = shortestFormW + labelGap;
  for (const interval of _SKIP_INTERVALS) {
    if (widthPerYear * interval >= minWidthNeeded) {
      return interval;
    }
  }
  return _SKIP_INTERVALS[_SKIP_INTERVALS.length - 1];
}

export function labelFitsSpan(labelW: number, spanInnerWidth: number): boolean {
  return labelW <= spanInnerWidth;
}

// A form is only used when the span leaves at least its own width of air to
// the next label, so labels never crowd; the gap rule remains as a floor for
// forms narrow enough that it is the stricter test.
const _FORM_SPAN_FACTOR = 2;

// Widest form that keeps the air to its neighbours (labelSpan = left-to-left
// distance of labelled years) and fits in the room its own span offers.
export function pickLargeLabelForm(
  labelSpan: number,
  spanInnerWidth: number,
  labelGap: number,
  forms: { form: LargeLabelForm; w: number }[],
): LargeLabelForm {
  for (const f of forms) {
    if (
      f.w * _FORM_SPAN_FACTOR <= labelSpan &&
      f.w + labelGap <= labelSpan &&
      labelFitsSpan(f.w, spanInnerWidth)
    ) {
      return f.form;
    }
  }
  return forms[forms.length - 1].form;
}

export function shouldLabelYear(
  v: number | string,
  periodType: PeriodType,
  skipInterval: number,
  calendar: CalendarType,
): boolean {
  const year = isFiscalYearQuarterAxis(periodType, calendar)
    ? getFiscalYear(v, "year-quarter", _FY_JULY)
    : decodePeriod(v, periodType).year;
  return year % skipInterval === 0;
}
