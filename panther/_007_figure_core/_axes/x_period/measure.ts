// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MeasuredText,
  MergedGridStyle,
  MergedXPeriodAxisStyle,
  PeriodType,
  RectCoordsDims,
  RenderContext,
  TextInfoUnkeyed,
} from "../../deps.ts";
import { getPeriodIdFromTime } from "../../deps.ts";
import { SIZING_SAMPLE } from "../../dimension_helpers.ts";
import type { YAxisWidthInfoBase } from "../../types.ts";
import type { XAxisConfig } from "../axis_configs.ts";
import {
  type CategoryAxisReach,
  endTickLabelReaches,
  type FlushEnds,
  tickLabelsStandPastTicks,
  ticksAndTickLabelsExtent,
} from "../slot_layout.ts";
import {
  getMinGapBetweenSmallPeriodLabels,
  getMinGapBetweenTickLabels,
  getSmallPeriodLabel,
  getSmallPeriodSteps,
  getYearLabelForms,
  getYearLabelIntervals,
  periodIndexInYear,
  type SmallPeriodType,
  type YearLabelForm,
  yearNumberOf,
} from "./helpers.ts";
import type { PeriodAxisTickLabel, XPeriodAxisMeasuredInfo } from "./types.ts";

type XPeriodAxisConfig = Extract<XAxisConfig, { type: "period" }>;

type LabelledSmallPeriods = NonNullable<
  XPeriodAxisMeasuredInfo["labelledSmallPeriods"]
>;

export function estimateXPeriodAxisTickLabelHeight(
  rc: RenderContext,
  sx: MergedXPeriodAxisStyle,
): number {
  return rc.mText(
    SIZING_SAMPLE.periodTick,
    sx.text.xPeriodAxisTickLabels,
    Infinity,
  ).dims.h();
}

// The probes start from the least the axis takes: its years alone, beside its
// ticks.
export function estimateMinXPeriodAxisHeight(
  rc: RenderContext,
  sx: MergedXPeriodAxisStyle,
  sg: MergedGridStyle,
): number {
  return measureXPeriodAxisHeight(
    sx,
    sg,
    estimateXPeriodAxisTickLabelHeight(rc, sx),
    false,
  );
}

function measureXPeriodAxisHeight(
  sx: MergedXPeriodAxisStyle,
  sg: MergedGridStyle,
  tickLabelRowsHeight: number,
  tickLabelsPastTicks: boolean,
): number {
  return sg.axisStrokeWidth +
    ticksAndTickLabelsExtent(sx, tickLabelsPastTicks, tickLabelRowsHeight);
}

// How far below the top of a period axis's first row of labels its years
// stand: the year label gap below its months or quarters, where it labels
// them.
export function yearLabelsOffset(
  sx: MergedXPeriodAxisStyle,
  smallPeriodLabels: PeriodAxisTickLabel[] | undefined,
): number {
  return smallPeriodLabels === undefined
    ? 0
    : tallest(smallPeriodLabels) + sx.yearLabelGap;
}

function tallest(labels: PeriodAxisTickLabel[]): number {
  return Math.max(0, ...labels.map((label) => label.mText.dims.h()));
}

// The axis lays out its labels and its ticks at the slot extent its lanes
// share, and decides there whether its labels stand past its ticks, so every
// lane draws them at the distance its height holds. Where it labels its
// months or quarters, which it does only where it may label every year, since
// under them it shows each year where it changes, they are its first row and
// its years stand below them, each under its year's first labelled one; else
// its years alone are its first row. A tick stands at every year boundary
// where a year is at least the gap wide, and else only where a labelled year
// starts, since a tick at every year would stand closer than its labels may.
export function measureXPeriodAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  slotExtent: number,
  config: XPeriodAxisConfig,
  gridStyle: MergedGridStyle,
): XPeriodAxisMeasuredInfo {
  const sx = config.axisStyle;
  const { periodType } = config;
  const minGapBetweenTickLabels = getMinGapBetweenTickLabels(sx);
  const keepsGapOf = (gap: number): KeepsGap => (a, b) =>
    (b.position - a.position) * slotExtent -
        (a.mText.dims.w() + b.mText.dims.w()) / 2 >= gap;
  const keepsGap = keepsGapOf(minGapBetweenTickLabels);

  const yearNumber = (periodId: number) =>
    yearNumberOf(periodId, periodType, sx.calendar);
  const measureYearLabel = measuredOnce(
    rc,
    sx.text.xPeriodAxisTickLabels,
    Number.POSITIVE_INFINITY,
  );
  const yearLabelWriterIn =
    (form: YearLabelForm): YearLabelWriter => (place, firstDrawn) => ({
      periodId: place.periodId,
      position: place.position,
      mText: measureYearLabel(form(yearNumber(place.periodId), firstDrawn)),
    });
  const forms = getYearLabelForms(periodType, sx.calendar, config.fiscalYear);
  const periods = periodsOnAxis(config);
  const years = yearsOnAxis(periods, periodType, slotExtent);

  const underSmallPeriods = periodType !== "year" &&
      sx.minYearLabelInterval <= 1
    ? labelSmallPeriods(
      rc,
      config,
      periodType,
      periods,
      slotExtent,
      keepsGapOf(getMinGapBetweenSmallPeriodLabels(sx)),
      (places) =>
        firstHolding(
          forms,
          (form) =>
            yearLabelsUnderSmallPeriods(
              places,
              yearLabelWriterIn(form),
              keepsGap,
            ),
          (labels) => keepGapThroughout(labels, keepsGap),
        )?.row,
    )
    : undefined;
  const { firstRow, yearLabels, interval } = underSmallPeriods === undefined
    ? labelYearsAlone(
      years,
      getYearLabelIntervals(sx),
      forms,
      yearLabelWriterIn,
      yearNumber,
      keepsGap,
    )
    : {
      firstRow: underSmallPeriods.labelledSmallPeriods.labels.map((label) => ({
        label,
        room: slotExtent,
      })),
      yearLabels: underSmallPeriods.yearLabels,
      interval: 1,
    };
  const tickLabelsPastTicks = tickLabelsStandPastTicks(
    "sides",
    firstRow.some(({ label, room }) => label.mText.dims.w() > room),
  );

  const isLabelledYear = (year: YearOnAxis) =>
    yearNumber(year.periodId) % interval === 0;
  const tickEveryYearBoundary = getPeriodsPerYear(periodType) * slotExtent >=
    minGapBetweenTickLabels;

  const heightIncludingXAxisStrokeWidth = measureXPeriodAxisHeight(
    sx,
    gridStyle,
    yearLabelsOffset(sx, underSmallPeriods?.labelledSmallPeriods.labels) +
      tallest(yearLabels),
    tickLabelsPastTicks,
  );
  const yAxisWidthIncludingStroke =
    yAxisWidthInfo.widthIncludingYAxisStrokeWidth;
  const xAxisRcd = innerRcd.getAdjusted((prev) => ({
    x: prev.x() + yAxisWidthIncludingStroke,
    y: prev.bottomY() - heightIncludingXAxisStrokeWidth,
    w: innerRcd.w() - yAxisWidthIncludingStroke,
    h: heightIncludingXAxisStrokeWidth,
  }));

  return {
    xAxisRcd,
    tickSlotEdges: [
      ...years
        .filter((year, k) =>
          k === 0 || tickEveryYearBoundary || isLabelledYear(year)
        )
        .map((year) => year.start),
      config.nTimePoints,
    ],
    labelledYearBoundaries: years
      .filter((year, k) => k > 0 && isLabelledYear(year))
      .map((year) => year.start),
    labelledSmallPeriods: underSmallPeriods?.labelledSmallPeriods,
    yearLabels,
    tickLabelsPastTicks,
  };
}

// Where a year label may stand: the period whose year it names, centred
// `position` slots from the axis's start.
type YearLabelPlace = { periodId: number; position: number };

// A year's label at its place, written in one form, whole where it is the
// first label its row draws.
type YearLabelWriter = (
  place: YearLabelPlace,
  firstDrawn: boolean,
) => PeriodAxisTickLabel;

// A period on the axis: its id, its slot's centre `position` slots from the
// axis's start, and its place in its year, from 0 at the year's first period.
type PeriodOnAxis = {
  periodId: number;
  position: number;
  indexInYear: number;
};

function periodsOnAxis(config: XPeriodAxisConfig): PeriodOnAxis[] {
  const { periodType, timeMin, nTimePoints, axisStyle } = config;
  return Array.from({ length: nTimePoints }, (_, i) => {
    const periodId = getPeriodIdFromTime(timeMin + i, periodType);
    return {
      periodId,
      position: i + 0.5,
      indexInYear: periodIndexInYear(periodId, periodType, axisStyle.calendar),
    };
  });
}

// A year with a period on the axis: the slot its first period on the axis
// stands in, `start`; its label's place, that period and the middle of its
// room, the part of the year on the axis; that room's extent; and whether it
// holds only part of the year.
type YearOnAxis = YearLabelPlace & {
  start: number;
  room: number;
  partial: boolean;
};

function yearsOnAxis(
  periods: PeriodOnAxis[],
  periodType: PeriodType,
  slotExtent: number,
): YearOnAxis[] {
  const starts = periods.flatMap((period, i) =>
    i === 0 || period.indexInYear === 0 ? [i] : []
  );
  return starts.map((start, k) => {
    const end = starts.at(k + 1) ?? periods.length;
    return {
      start,
      periodId: periods[start].periodId,
      position: (start + end) / 2,
      room: (end - start) * slotExtent,
      partial: end - start < getPeriodsPerYear(periodType),
    };
  });
}

type KeepsGap = (a: PeriodAxisTickLabel, b: PeriodAxisTickLabel) => boolean;

function keepGapThroughout(
  labels: PeriodAxisTickLabel[],
  keepsGap: KeepsGap,
): boolean {
  return labels.every((label, k) => k === 0 || keepsGap(labels[k - 1], label));
}

// The first choice whose row holds, with its row, or none where none does.
function firstHolding<C, R>(
  choices: C[],
  layOut: (choice: C) => R,
  holds: (row: R) => boolean,
): { choice: C; row: R } | undefined {
  for (const choice of choices) {
    const row = layOut(choice);
    if (holds(row)) {
      return { choice, row };
    }
  }
  return undefined;
}

// Each text measured once, in one font at one wrap width.
function measuredOnce(
  rc: RenderContext,
  ti: TextInfoUnkeyed,
  maxWidth: number,
): (text: string) => MeasuredText {
  const measured = new Map<string, MeasuredText>();
  return (text) => {
    const mText = measured.get(text) ?? rc.mText(text, ti, maxWidth);
    measured.set(text, mText);
    return mText;
  };
}

// A month or a quarter axis labels its periods at the least step at which it
// labels one, every two neighbouring labels keep the wider gap between months
// or quarters, and its years below them, in some form, keep the gap between
// tick labels, and else none: an axis shorter than a step may hold none of
// that step's labelled periods.
function labelSmallPeriods(
  rc: RenderContext,
  config: XPeriodAxisConfig,
  periodType: SmallPeriodType,
  periods: PeriodOnAxis[],
  slotExtent: number,
  smallPeriodsKeepGap: KeepsGap,
  yearLabelsUnder: (
    places: YearLabelPlace[],
  ) => PeriodAxisTickLabel[] | undefined,
):
  | {
    labelledSmallPeriods: LabelledSmallPeriods;
    yearLabels: PeriodAxisTickLabel[];
  }
  | undefined {
  for (const step of getSmallPeriodSteps(periodType)) {
    const stepped = periods.filter((period) => period.indexInYear % step === 0);
    const labels = smallPeriodLabelsAt(
      rc,
      config,
      periodType,
      stepped,
      step * slotExtent,
    );
    const yearLabels = labels.length > 0 &&
        keepGapThroughout(labels, smallPeriodsKeepGap)
      ? yearLabelsUnder(
        stepped.filter((period, k) => k === 0 || period.indexInYear === 0),
      )
      : undefined;
    if (yearLabels !== undefined) {
      return { labelledSmallPeriods: { step, labels }, yearLabels };
    }
  }
  return undefined;
}

// Each labelled month or quarter names its period, centred on its slot,
// measured at its step's extent once for each name it takes.
function smallPeriodLabelsAt(
  rc: RenderContext,
  config: XPeriodAxisConfig,
  periodType: SmallPeriodType,
  periods: PeriodOnAxis[],
  stepExtent: number,
): PeriodAxisTickLabel[] {
  const sx = config.axisStyle;
  const measure = measuredOnce(
    rc,
    sx.text.xPeriodAxisTickLabels,
    stepExtent,
  );
  return periods.map(({ periodId, position }) => ({
    periodId,
    position,
    mText: measure(getSmallPeriodLabel(periodId, periodType, sx.calendar)),
  }));
}

// Under its months or quarters the axis's first year, whose first labelled
// period may stand close before the next year's first, is labelled only where
// its label keeps the gap from the next year's, which is then the first drawn.
function yearLabelsUnderSmallPeriods(
  places: YearLabelPlace[],
  labelOf: YearLabelWriter,
  keepsGap: KeepsGap,
): PeriodAxisTickLabel[] {
  const labelled = (from: YearLabelPlace[]) =>
    from.map((place, k) => labelOf(place, k === 0));
  const withFirst = labelled(places);
  const [first, next] = withFirst;
  return next === undefined || keepsGap(first, next)
    ? withFirst
    : labelled(places.slice(1));
}

type YearLabelAlone = { label: PeriodAxisTickLabel; room: number };

// Its years alone are labelled at the least interval and in the first form at
// which it labels a year and every two neighbouring labels keep the gap, an
// end's partial year, drawn only where it keeps it, aside. Where none does,
// they are labelled at the last interval and form that labels a year, since a
// row that labels none keeps the gap but names no year, and where none labels
// one the axis takes its least interval.
function labelYearsAlone(
  years: YearOnAxis[],
  intervals: number[],
  forms: YearLabelForm[],
  yearLabelWriterIn: (form: YearLabelForm) => YearLabelWriter,
  yearNumber: (periodId: number) => number,
  keepsGap: KeepsGap,
): {
  firstRow: YearLabelAlone[];
  yearLabels: PeriodAxisTickLabel[];
  interval: number;
} {
  const choices = intervals.flatMap((interval) =>
    forms.map((form) => ({ interval, form }))
  );
  const labelledAt = (
    { interval, form }: { interval: number; form: YearLabelForm },
  ) =>
    yearLabelsAloneIn(
      years.filter((year) => yearNumber(year.periodId) % interval === 0),
      yearLabelWriterIn(form),
      keepsGap,
    );
  const labelsAYear = (row: YearLabelAlone[]) => row.length > 0;
  const { choice, row } = firstHolding(
    choices,
    labelledAt,
    (row) =>
      labelsAYear(row) &&
      keepGapThroughout(row.map(({ label }) => label), keepsGap),
  ) ??
    firstHolding(choices.toReversed(), labelledAt, labelsAYear) ??
    { choice: choices[0], row: labelledAt(choices[0]) };
  return {
    firstRow: row,
    yearLabels: row.map(({ label }) => label),
    interval: choice.interval,
  };
}

// A labelled year alone, its label in one form, is centred in its room. A
// whole year's label is drawn, and a partial year's at either end only where
// it fits its room and keeps the gap from the label drawn before it and from
// the whole year's after it, which it then precedes as the first drawn.
function yearLabelsAloneIn(
  years: YearOnAxis[],
  labelOf: YearLabelWriter,
  keepsGap: KeepsGap,
): YearLabelAlone[] {
  return years.reduce<YearLabelAlone[]>((drawn, year, k) => {
    const label = labelOf(year, drawn.length === 0);
    const previous = drawn.at(-1)?.label;
    const next = years.at(k + 1);
    if (
      !year.partial || (
        label.mText.dims.w() <= year.room &&
        (previous === undefined || keepsGap(previous, label)) &&
        (next === undefined || next.partial ||
          keepsGap(label, labelOf(next, false)))
      )
    ) {
      drawn.push({ label, room: year.room });
    }
    return drawn;
  }, []);
}

// Each row's first and last labels stand nearest the axis's ends, so they
// alone can reach past them, where wider than twice their distance from the
// end: a month or a quarter centred on its slot, which at a step above 1 need
// not be the end slot, and a year under its first labelled one or in its room.
export function xPeriodAxisEndTickLabels(
  mx: XPeriodAxisMeasuredInfo,
  flush: FlushEnds,
): CategoryAxisReach[] {
  const centred = (label: PeriodAxisTickLabel | undefined) =>
    label === undefined
      ? undefined
      : { position: label.position, halfExtent: label.mText.dims.w() / 2 };
  return [
    mx.labelledSmallPeriods?.labels ?? [],
    mx.yearLabels,
  ].flatMap((labels) =>
    endTickLabelReaches(flush, centred(labels.at(0)), centred(labels.at(-1)))
  );
}

function getPeriodsPerYear(periodType: PeriodType): number {
  if (periodType === "year-month") {
    return 12;
  }
  if (periodType === "year-quarter") {
    return 4;
  }
  return 1;
}
