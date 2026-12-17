// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { ChartGridPrimitive, RectCoordsDims } from "../deps.ts";
import type { SubChart } from "../sub_charts.ts";
import type { OverhangClearance, ValueRange } from "../types.ts";
import type { MeasuredXAxis } from "./measure_x_axis.ts";
import type { MeasuredYAxis } from "./measure_y_axis.ts";
import {
  centeredLineWidth,
  type FlushEnds,
  slotCoord,
  type SlotLayout,
} from "./slot_layout.ts";
import { calculateVerticalGridLinesForLaneXPeriod } from "./x_period/grid_lines.ts";
import { calculateVerticalGridLinesForLaneXValue } from "./x_value/grid_lines.ts";
import { calculateHorizontalGridLinesForTier as calculateHorizontalGridLinesForTierYValue } from "./y_value/grid_lines.ts";

// The grid is bounded as a plot area is. Along each value axis it ends at the
// outer edge of the end grid line marking each end of the range, half a grid
// line past it, but at a flush end at the range's end, the inner edge of the
// axis line that marks it there. Along a category axis it is the sub-chart's
// whole extent.
export function gridRcd(
  { rcd, axisSides }: Pick<SubChart, "rcd" | "axisSides">,
  valueClearances: { x?: OverhangClearance; y?: OverhangClearance },
  gridLineStrokeWidth: number,
): RectCoordsDims {
  const cut = (
    clearance: OverhangClearance | undefined,
    end: keyof OverhangClearance,
    flush: boolean,
  ) =>
    clearance === undefined || flush
      ? 0
      : clearance[end] - gridLineStrokeWidth / 2;
  return rcd.getPadded({
    top: cut(valueClearances.y, "end", axisSides.top),
    right: cut(valueClearances.x, "end", axisSides.right),
    bottom: cut(valueClearances.y, "start", axisSides.bottom),
    left: cut(valueClearances.x, "start", axisSides.left),
  });
}

export function calculateValueAndValueGridLines(
  subChart: Extract<SubChart, { kind: "value-and-value" }>,
  xAxis: Extract<MeasuredXAxis, { type: "value" }>,
  yAxis: Extract<MeasuredYAxis, { type: "value" }>,
): {
  horizontalLines: { y: number; tickValue: number }[];
  verticalLines: { x: number; tickValue: number }[];
} {
  const { axisSides } = subChart;
  return {
    horizontalLines: clearOfFlushEnds(
      calculateHorizontalGridLinesForTierYValue(
        subChart.i_tier,
        yAxis.info,
        subChart.rcd.y(),
        subChart.rcd.h(),
        subChart.yValueClearance,
      ),
      subChart.yValueRange,
      { start: axisSides.bottom, end: axisSides.top },
    ),
    verticalLines: clearOfFlushEnds(
      calculateVerticalGridLinesForLaneXValue(
        subChart.i_lane,
        xAxis.info.xValueAxisHeightInfo,
        subChart.rcd.x(),
        subChart.rcd.w(),
        subChart.xValueClearance,
      ),
      subChart.xValueRange,
      { start: axisSides.left, end: axisSides.right },
    ),
  };
}

export function calculateXAxisGridLines(
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  xAxis: MeasuredXAxis,
  gridLineStrokeWidth: number,
): ChartGridPrimitive["verticalLines"] {
  const { axisSides } = subChart;
  return xAxis.type === "value"
    ? clearOfFlushEnds(
      calculateVerticalGridLinesForLaneXValue(
        subChart.i_lane,
        xAxis.info.xValueAxisHeightInfo,
        subChart.rcd.x(),
        subChart.rcd.w(),
        subChart.valueClearance,
      ),
      subChart.valueRange,
      { start: axisSides.left, end: axisSides.right },
    )
    : verticalCategoryGridLines(subChart, xAxis, gridLineStrokeWidth);
}

export function calculateYAxisGridLines(
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  yAxis: MeasuredYAxis,
  gridLineStrokeWidth: number,
): ChartGridPrimitive["horizontalLines"] {
  const { axisSides } = subChart;
  return yAxis.type === "value"
    ? clearOfFlushEnds(
      calculateHorizontalGridLinesForTierYValue(
        subChart.i_tier,
        yAxis.info,
        subChart.rcd.y(),
        subChart.rcd.h(),
        subChart.valueClearance,
      ),
      subChart.valueRange,
      { start: axisSides.bottom, end: axisSides.top },
    )
    : categoryGridLines(
      subChart.slots,
      { start: axisSides.top, end: axisSides.bottom },
      gridLineStrokeWidth,
    ).map(({ at, ...width }) => ({ y: at, ...width }));
}

// A value axis's grid lines are centred on its ticks' values, but none
// stands at a flush end of its range, which the axis line standing there
// marks.
function clearOfFlushEnds<T extends { tickValue: number }>(
  lines: T[],
  { valueMin, valueMax }: ValueRange,
  flush: { start: boolean; end: boolean },
): T[] {
  return lines.filter((line) =>
    !(flush.start && line.tickValue === valueMin) &&
    !(flush.end && line.tickValue === valueMax)
  );
}

function verticalCategoryGridLines(
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  xAxis: Extract<MeasuredXAxis, { type: "text" | "period" }>,
  gridLineStrokeWidth: number,
): ChartGridPrimitive["verticalLines"] {
  const flush = {
    start: subChart.axisSides.left,
    end: subChart.axisSides.right,
  };
  switch (xAxis.type) {
    case "text":
      return categoryGridLines(subChart.slots, flush, gridLineStrokeWidth)
        .map(({ at, ...width }) => ({ x: at, ...width }));
    case "period":
      return calculateVerticalGridLinesForLaneXPeriod(
        subChart.slots,
        flush,
        gridLineStrokeWidth,
        xAxis.info,
        xAxis.config.periodType,
        xAxis.config.timeMin,
        xAxis.config.nTimePoints,
        xAxis.config.axisStyle.showEveryNthTick,
        xAxis.config.axisStyle.calendar,
      );
  }
}

// At the slots' centres where the ticks stand there, else at every slot
// edge but a flush end's, where the axis line standing there marks the end.
function categoryGridLines(
  slots: SlotLayout,
  flush: FlushEnds,
  gridLineStrokeWidth: number,
): { at: number; strokeWidth?: number }[] {
  if (slots.tickPlacement === "center") {
    const width = centeredLineWidth(slots, gridLineStrokeWidth);
    return Array.from({ length: slots.nSlots }, (_, k) => ({
      at: slotCoord(slots, k + 0.5),
      ...width,
    }));
  }
  const first = flush.start ? 1 : 0;
  const last = flush.end ? slots.nSlots - 1 : slots.nSlots;
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, i) => ({ at: slotCoord(slots, first + i) }),
  );
}
