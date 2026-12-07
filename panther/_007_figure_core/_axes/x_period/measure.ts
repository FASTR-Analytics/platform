// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MergedGridStyle,
  MergedXPeriodAxisStyle,
  PeriodType,
  RectCoordsDims,
  RenderContext,
} from "../../deps.ts";
import { SIZING_SAMPLE } from "../../dimension_helpers.ts";
import type { OverhangClearance, YAxisWidthInfoBase } from "../../types.ts";
import { computeSlotExtent } from "../slot_layout.ts";
import {
  calculateYearSkipInterval,
  getLabelGap,
  getLargeLabelExemplar,
  getLargeLabelForms,
  getPeriodAxisInfo,
  labelFitsSpan,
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

// The axis's type is chosen from the slot extent its category clearance
// leaves.
export function measureXPeriodAxis(
  rc: RenderContext,
  innerRcd: RectCoordsDims,
  yAxisWidthInfo: YAxisWidthInfoBase,
  uniformSubChartWidth: number,
  clearance: OverhangClearance,
  periodType: "year-month" | "year-quarter" | "year",
  nTimePoints: number,
  axisStyle: MergedXPeriodAxisStyle,
  gridStyle: MergedGridStyle,
): XPeriodAxisMeasuredInfo {
  const sx = axisStyle;

  const yAxisWidthIncludingStroke =
    yAxisWidthInfo.widthIncludingYAxisStrokeWidth;

  const xAxisW = innerRcd.w() - yAxisWidthIncludingStroke;

  const slotExtent = computeSlotExtent(
    uniformSubChartWidth - clearance.start - clearance.end,
    nTimePoints,
    periodType === "year" && !sx.forceSideTicksWhenYear,
    gridStyle.gridLineStrokeWidth,
  );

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

  const largeLabelForms = getLargeLabelForms(periodType, sx.calendar).map((
    form,
  ) => ({
    form,
    w: rc
      .mText(
        getLargeLabelExemplar(form),
        sx.text.xPeriodAxisTickLabels,
        Number.POSITIVE_INFINITY,
      )
      .dims.w(),
  }));
  const shortestFormW = largeLabelForms[largeLabelForms.length - 1].w;

  // Year-centered advances one increment per year with no grid stroke between
  // periods; every other rung advances stroke + increment per period.
  const isYearCentered = periodAxisType === "year-centered";
  const widthPerYear = isYearCentered
    ? slotExtent
    : getPeriodsPerYear(periodType) *
      (slotExtent + gridStyle.gridLineStrokeWidth);

  const labelGap = getLabelGap(sx);
  const yearSkipInterval = Math.max(
    sx.showEveryNthTick,
    calculateYearSkipInterval(widthPerYear, shortestFormW, labelGap),
  );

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

function getPeriodsPerYear(periodType: PeriodType): number {
  if (periodType === "year-month") {
    return 12;
  }
  if (periodType === "year-quarter") {
    return 4;
  }
  return 1;
}
