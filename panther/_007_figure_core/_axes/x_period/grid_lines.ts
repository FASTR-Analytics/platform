// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getPeriodIdFromTime } from "../../deps.ts";
import type { ChartGridPrimitive, PeriodType } from "../../deps.ts";
import { type FlushEnds, slotCoord, type SlotLayout } from "../slot_layout.ts";

// A period axis draws a grid line where each labelled year starts, and none
// at another year's boundary, so its lines mark the years its labels name. It
// draws a line at each end, but none at a flush end, where the axis line
// standing there marks the end.
export function calculateVerticalGridLinesForLaneXPeriod(
  slots: SlotLayout,
  flush: FlushEnds,
  labelledYearBoundaries: number[],
  periodType: PeriodType,
  timeMin: number,
  nTimePoints: number,
): ChartGridPrimitive["verticalLines"] {
  const lineAt = (slotEdge: number) => ({
    x: slotCoord(slots, slotEdge),
    tickValue: getPeriodIdFromTime(timeMin + slotEdge, periodType),
  });
  return [
    ...(flush.start ? [] : [lineAt(0)]),
    ...labelledYearBoundaries.map(lineAt),
    ...(flush.end ? [] : [{ x: slotCoord(slots, nTimePoints) }]),
  ];
}
