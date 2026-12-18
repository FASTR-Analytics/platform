// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  FiscalYearRule,
  MeasuredText,
  MergedGridStyle,
  MergedXPeriodAxisStyle,
  PeriodType,
  RectCoordsDims,
  RenderContext,
} from "../../deps.ts";
import { getPeriodIdFromTime } from "../../deps.ts";
import { SIZING_SAMPLE } from "../../dimension_helpers.ts";
import type { YAxisWidthInfoBase } from "../../types.ts";
import type { XAxisConfig } from "../axis_configs.ts";
import {
  type CategoryAxisReach,
  type CategoryTickPlacement,
  endTickLabelReaches,
  type FlushEnds,
  strokeReservesOf,
} from "../slot_layout.ts";
import {
  calculateYearSkipInterval,
  getLabelGap,
  getLargeLabelExemplar,
  getLargeLabelForms,
  getLargePeriodLabel,
  getPeriodAxisInfo,
  labelFitsSpan,
  pickLargeLabelForm,
} from "./helpers.ts";
import type { XPeriodAxisMeasuredInfo } from "./types.ts";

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

export function estimateMinXPeriodAxisHeight(
  rc: RenderContext,
  sx: MergedXPeriodAxisStyle,
  sg: MergedGridStyle,
): number {
  return sg.axisStrokeWidth + estimateXPeriodAxisTickLabelHeight(rc, sx) +
    sx.periodLabelLargeTopPadding;
}

// The axis's type is chosen from the slot extent its lanes share.
export function measureXPeriodAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  slotExtent: number,
  tickPlacement: CategoryTickPlacement,
  periodType: "year-month" | "year-quarter" | "year",
  fiscalYear: FiscalYearRule | undefined,
  axisStyle: MergedXPeriodAxisStyle,
  gridStyle: MergedGridStyle,
): XPeriodAxisMeasuredInfo {
  const sx = axisStyle;

  const yAxisWidthIncludingStroke =
    yAxisWidthInfo.widthIncludingYAxisStrokeWidth;

  const xAxisW = innerRcd.w() - yAxisWidthIncludingStroke;

  const { periodAxisType, maxTickH, periodAxisSmallTickH } = getPeriodAxisInfo(
    rc,
    periodType,
    axisStyle,
    slotExtent,
  );

  const heightIncludingXAxisStrokeWidth = gridStyle.axisStrokeWidth + maxTickH;

  const xAxisRcd = innerRcd.getAdjusted((prev) => ({
    x: prev.x() + yAxisWidthIncludingStroke,
    y: prev.bottomY() - heightIncludingXAxisStrokeWidth,
    w: xAxisW,
    h: heightIncludingXAxisStrokeWidth,
  }));

  const largeLabelForms = getLargeLabelForms(
    periodType,
    sx.calendar,
    fiscalYear,
  ).map((form) => ({
    form,
    w: rc
      .mText(
        getLargeLabelExemplar(form, fiscalYear),
        sx.text.xPeriodAxisTickLabels,
        Number.POSITIVE_INFINITY,
      )
      .dims.w(),
  }));
  const shortestFormW = largeLabelForms[largeLabelForms.length - 1].w;

  // A year advances its periods' slots and the strokes kept between them: an
  // annual axis forced to its slots' sides keeps one between each pair, and
  // every other period axis none.
  const isYearCentered = periodAxisType === "year-centered";
  const widthPerYear = getPeriodsPerYear(periodType) *
    (slotExtent + strokeReservesOf(
      { tickPlacement, gridLineStrokeWidth: gridStyle.gridLineStrokeWidth },
      { start: false, end: false },
    ).between);

  const labelGap = getLabelGap(sx);
  const yearSkipInterval = Math.max(
    sx.showEveryNthTick,
    calculateYearSkipInterval(widthPerYear, shortestFormW, labelGap),
  );

  // A year label starts the label gap past its boundary tick and stops at the
  // next boundary's, each tick reaching half its width into the year.
  const boundaryTicksEveryYear = !isYearCentered &&
    labelFitsSpan(
      shortestFormW,
      widthPerYear - gridStyle.gridLineStrokeWidth - labelGap,
    );

  return {
    slotExtent,
    xAxisRcd,
    periodAxisType,
    periodAxisSmallTickH,
    largeLabelForms,
    yearSkipInterval,
    labelSpan: widthPerYear * yearSkipInterval,
    labelGap,
    boundaryTicksEveryYear,
  };
}

// A year-centred axis's year, in the widest form its label span takes,
// wrapped across the slots it is labelled every so many of.
export function measureYearCenteredLabel(
  rc: RenderContext,
  mx: XPeriodAxisMeasuredInfo,
  config: Extract<XAxisConfig, { type: "period" }>,
  periodId: number,
): MeasuredText {
  const form = pickLargeLabelForm(
    mx.labelSpan,
    mx.labelSpan,
    mx.labelGap,
    mx.largeLabelForms,
  );
  return rc.mText(
    getLargePeriodLabel(periodId, form, config.periodType, config.fiscalYear),
    config.axisStyle.text.xPeriodAxisTickLabels,
    mx.slotExtent * mx.yearSkipInterval,
  );
}

// A year-centred axis labels every so many slots from its first, each year
// centred on its slot, so its first and its last labelled years can reach
// past its ends. Every other period axis keeps its labels within their slots
// and its years within their spans.
export function xPeriodAxisEndTickLabels(
  rc: RenderContext,
  mx: XPeriodAxisMeasuredInfo,
  config: Extract<XAxisConfig, { type: "period" }>,
  flush: FlushEnds,
): CategoryAxisReach[] {
  if (mx.periodAxisType !== "year-centered" || config.nTimePoints === 0) {
    return [];
  }
  const labelAt = (ordinal: number) => ({
    ordinal,
    halfExtent: measureYearCenteredLabel(
      rc,
      mx,
      config,
      getPeriodIdFromTime(config.timeMin + ordinal, config.periodType),
    ).dims.w() / 2,
  });
  const lastLabelled =
    Math.floor((config.nTimePoints - 1) / mx.yearSkipInterval) *
    mx.yearSkipInterval;
  return endTickLabelReaches(flush, labelAt(0), labelAt(lastLabelled));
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
