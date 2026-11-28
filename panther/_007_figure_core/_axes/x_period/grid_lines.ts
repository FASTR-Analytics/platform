// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getPeriodIdFromTime } from "../../deps.ts";
import type { CalendarType, PeriodType } from "../../deps.ts";
import { slotCoord, type SlotLayout } from "../slot_layout.ts";
import { isLargePeriod } from "./helpers.ts";
import type { XPeriodAxisMeasuredInfo } from "./types.ts";

export function calculateVerticalGridLinesForLaneXPeriod(
  slots: SlotLayout,
  xPeriodAxisMeasuredInfo: XPeriodAxisMeasuredInfo,
  periodType: PeriodType,
  timeMin: number,
  nTimePoints: number,
  showEveryNthTick: number,
  calendar: CalendarType,
): { x: number; tickValue?: number }[] {
  const mx = xPeriodAxisMeasuredInfo;
  const verticalGridLines: { x: number; tickValue?: number }[] = [];

  for (let i_value = 0; i_value < nTimePoints; i_value++) {
    const time = timeMin + i_value;
    const period = getPeriodIdFromTime(time, periodType);
    const isLargeTick = mx.periodAxisType !== "year-centered" &&
      (i_value === 0 || isLargePeriod(period, periodType, calendar));

    if (isLargeTick) {
      verticalGridLines.push({
        x: slotCoord(slots, i_value),
        tickValue: period,
      });
    } else {
      if (mx.periodAxisSmallTickH !== "none") {
        if (mx.periodAxisType === "year-centered") {
          if (i_value % showEveryNthTick === 0) {
            verticalGridLines.push({
              x: slotCoord(slots, i_value + 0.5),
              tickValue: period,
            });
          }
        }
      }
    }
  }

  // Add final grid line at right edge (only for non-centered period axis)
  if (mx.periodAxisType !== "year-centered") {
    verticalGridLines.push({ x: slotCoord(slots, nTimePoints) });
  }

  return verticalGridLines;
}
