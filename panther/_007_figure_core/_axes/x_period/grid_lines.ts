// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getPeriodIdFromTime } from "../../deps.ts";
import type {
  CalendarType,
  ChartGridPrimitive,
  PeriodType,
} from "../../deps.ts";
import {
  centeredLineWidth,
  type FlushEnds,
  slotCoord,
  type SlotLayout,
} from "../slot_layout.ts";
import { isLargePeriod } from "./helpers.ts";
import type { XPeriodAxisMeasuredInfo } from "./types.ts";

// A year-centred axis draws its lines at the centres of every so many of its
// slots, each no wider than its slot. Every other period axis draws its year
// lines on their boundaries and a line at its far end, but none at a flush
// end, where the axis line standing there marks the end.
export function calculateVerticalGridLinesForLaneXPeriod(
  slots: SlotLayout,
  flush: FlushEnds,
  gridLineStrokeWidth: number,
  xPeriodAxisMeasuredInfo: XPeriodAxisMeasuredInfo,
  periodType: PeriodType,
  timeMin: number,
  nTimePoints: number,
  showEveryNthTick: number,
  calendar: CalendarType,
): ChartGridPrimitive["verticalLines"] {
  const mx = xPeriodAxisMeasuredInfo;
  if (mx.periodAxisType === "year-centered") {
    const width = centeredLineWidth(slots, gridLineStrokeWidth);
    return Array.from({ length: nTimePoints }, (_, i_value) => i_value)
      .filter((i_value) => i_value % showEveryNthTick === 0)
      .map((i_value) => ({
        x: slotCoord(slots, i_value + 0.5),
        tickValue: getPeriodIdFromTime(timeMin + i_value, periodType),
        ...width,
      }));
  }
  const yearLines = Array.from({ length: nTimePoints }, (_, i_value) => ({
    i_value,
    period: getPeriodIdFromTime(timeMin + i_value, periodType),
  }))
    .filter(({ i_value, period }) =>
      i_value === 0 ? !flush.start : isLargePeriod(period, periodType, calendar)
    )
    .map(({ i_value, period }) => ({
      x: slotCoord(slots, i_value),
      tickValue: period,
    }));
  return flush.end
    ? yearLines
    : [...yearLines, { x: slotCoord(slots, nTimePoints) }];
}
