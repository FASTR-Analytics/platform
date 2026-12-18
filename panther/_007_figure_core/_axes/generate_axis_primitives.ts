// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  ChartAxisPrimitive,
  ChartValueAxis,
  ItemCoordinate,
  MergedGridStyle,
  NestedIdentity,
  RectCoordsDims,
  RenderContext,
} from "../deps.ts";
import {
  buildItem,
  Coordinates,
  getPeriodIdFromTime,
  itemCoordinate,
  labelBoxRcd,
  withPaintedBounds,
  Z_INDEX,
} from "../deps.ts";
import {
  type ChartItemDataDimensions,
  periodCoordinate,
} from "../chart_items.ts";
import type { AxisSides } from "../dimension_helpers.ts";
import type { SubChart } from "../sub_charts.ts";
import type { OverhangClearance } from "../types.ts";
import { axisRangeInsets, gridRcd } from "./grid_lines.ts";
import type { MeasuredXAxis } from "./measure_x_axis.ts";
import type { MeasuredYAxis } from "./measure_y_axis.ts";
import {
  centeredLineWidth,
  type FlushEnds,
  slotCoord,
  type SlotLayout,
  tickLabelDistance,
} from "./slot_layout.ts";
import { getValueAxisTickPositions } from "./value_axis_tick_positions.ts";
import { yearLabelsOffset } from "./x_period/measure.ts";
import type { PeriodAxisTickLabel } from "./x_period/types.ts";
import { measureXTextTickLabel } from "./x_text/measure.ts";

// The side of the sub-charts a value axis stands on: its tick labels stand
// beyond its axis line on that side, aligned toward the line.
type ValueAxisPlacement = "left" | "right" | "bottom" | "top";

// Tick label alignment for value axes. "center" centers every label on its
// tick; "inset" pulls the first/last labels inward so they stay within the
// value axis extent without any overhang clearance.
function getValueAxisTickLabelAlignment(
  i_tick: number,
  nTicks: number,
  mode: "center" | "inset",
  placement: ValueAxisPlacement,
): { alignH: AlignH; alignV: AlignV } {
  if (placement === "bottom" || placement === "top") {
    const alignV = placement === "bottom" ? "top" : "bottom";
    if (mode === "center" || nTicks <= 1) {
      return { alignH: "center", alignV };
    }
    if (i_tick === 0) {
      return { alignH: "left", alignV };
    }
    if (i_tick === nTicks - 1) {
      return { alignH: "right", alignV };
    }
    return { alignH: "center", alignV };
  }
  const alignH = placement === "left" ? "right" : "left";
  if (mode === "center" || nTicks <= 1) {
    return { alignH, alignV: "middle" };
  }
  if (i_tick === 0) {
    return { alignH, alignV: "bottom" };
  }
  if (i_tick === nTicks - 1) {
    return { alignH, alignV: "top" };
  }
  return { alignH, alignV: "middle" };
}

export function generateXTextAxisPrimitive(
  rc: RenderContext,
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  xAxis: Extract<MeasuredXAxis, { type: "text" }>,
  gridStyle: MergedGridStyle,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const mx = xAxis.info;
  const sx = xAxis.config.axisStyle;
  const sg = gridStyle;
  const { rcd, slots, axisSides } = subChart;
  const identity = xAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_lane,
  );

  const axisY = mx.xAxisRcd.y() + sg.axisStrokeWidth / 2;
  const ticks: ChartAxisPrimitive["ticks"] = [];

  const tickY = mx.xAxisRcd.y() + sg.axisStrokeWidth;
  const labelY = tickY + tickLabelDistance(sx, mx.tickLabelsPastTicks);
  const tickAt = categoryTickAt(
    slots,
    { start: axisSides.left, end: axisSides.right },
    [rcd.x(), rcd.rightX()],
    sg,
  );
  const xTick = (tick: CategoryTick) => ({
    position: new Coordinates([tick.at, tickY]),
    tickLine: {
      start: new Coordinates([tick.at, tickY]),
      end: new Coordinates([tick.at, tickY + sx.tickLength]),
      ...tick.width,
    },
  });

  for (const [ordinal, i_value] of subChart.slotOrder.entries()) {
    const indicatorMember = xAxis.config.indicatorMembers[i_value];
    const label: TickLabel = {
      mText: measureXTextTickLabel(
        rc,
        indicatorMember.label,
        sx,
        mx.verticalTickLabelMaxHeight,
        slots.slotExtent,
      ),
      position: new Coordinates([slotCoord(slots, ordinal + 0.5), labelY]),
      alignH: "center",
      alignV: "top",
    };
    ticks.push({
      ...xTick(tickAt(ordinal)),
      label,
      value: indicatorMember,
      ...tickIdentity(
        identity.coordinates,
        itemCoordinate(itemDataDimensions.indicator?.name, indicatorMember),
        label,
      ),
    });
  }

  if (slots.tickPosition !== "center") {
    ticks.push({ ...xTick(tickAt(subChart.nSlots)), value: "" });
  }

  return withPaintedBounds({
    type: "chart-axis",
    key: `x-text-axis-${subChart.i_pane}-${subChart.i_lane}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "x-text", ...identity.meta },
    ticks,
    axisLine: xAxisLine(axisY, rcd, axisSides, sg),
    tickStyle: axisTickStyle(sg),
    zIndex: Z_INDEX.AXIS,
  });
}

// Where a category axis's tick stands along it and its width where that
// differs from the grid line's: at a slot's centre no wider than the slot; at
// a flush end on the axis line standing there, as wide as that line.
type CategoryTick = { at: number; width: { strokeWidth?: number } };

// A category axis's tick at its slot `position`, its centre where its ticks
// stand at the slots' centres and its edge otherwise. `[from, to]` is the
// sub-chart's extent along the axis, whose ends the flush axis lines stand
// beyond.
function categoryTickAt(
  slots: SlotLayout,
  flush: FlushEnds,
  [from, to]: [number, number],
  sg: MergedGridStyle,
): (position: number) => CategoryTick {
  return (position) => {
    if (slots.tickPosition === "center") {
      return {
        at: slotCoord(slots, position + 0.5),
        width: centeredLineWidth(slots, sg.gridLineStrokeWidth),
      };
    }
    const onAxisLine = position === 0 && flush.start
      ? from - sg.axisStrokeWidth / 2
      : position === slots.nSlots && flush.end
      ? to + sg.axisStrokeWidth / 2
      : undefined;
    return {
      at: onAxisLine ?? slotCoord(slots, position),
      width: flushTickWidth(onAxisLine, sg),
    };
  };
}

// A period axis's ticks stand at the slot edges its measure chose, and its
// labels in their rows, each centred where its measure placed it along the
// axis. A month, a quarter and an annual axis's year names its period; a year
// over months or quarters names none.
export function generateXPeriodAxisPrimitive(
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  xAxis: Extract<MeasuredXAxis, { type: "period" }>,
  gridStyle: MergedGridStyle,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const mx = xAxis.info;
  const sx = xAxis.config.axisStyle;
  const sg = gridStyle;
  const { periodType, timeMin, nTimePoints, dimension } = xAxis.config;
  const { rcd, slots, axisSides } = subChart;
  const identity = xAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_lane,
  );

  const axisY = mx.xAxisRcd.y() + sg.axisStrokeWidth / 2;
  const tickY = mx.xAxisRcd.y() + sg.axisStrokeWidth;
  const tickAt = categoryTickAt(
    slots,
    { start: axisSides.left, end: axisSides.right },
    [rcd.x(), rcd.rightX()],
    sg,
  );
  const ticks = mx.tickSlotEdges.map((edge) => {
    const tick = tickAt(edge);
    return {
      position: new Coordinates([tick.at, tickY]),
      tickLine: {
        start: new Coordinates([tick.at, tickY]),
        end: new Coordinates([tick.at, tickY + sx.tickLength]),
        ...tick.width,
      },
      value: edge === nTimePoints
        ? ""
        : getPeriodIdFromTime(timeMin + edge, periodType),
    };
  });

  const firstRowY = tickY + tickLabelDistance(sx, mx.tickLabelsPastTicks);
  const labelled = (
    label: PeriodAxisTickLabel,
    y: number,
    namesPeriod: boolean,
  ): ChartAxisPrimitive["ticks"][number] => {
    const tickLabel: TickLabel = {
      mText: label.mText,
      position: new Coordinates([slotCoord(slots, label.position), y]),
      alignH: "center",
      alignV: "top",
    };
    return {
      position: tickLabel.position,
      label: tickLabel,
      value: label.periodId,
      ...(namesPeriod
        ? tickIdentity(
          identity.coordinates,
          periodCoordinate(dimension, label.periodId),
          tickLabel,
        )
        : {}),
    };
  };
  const smallPeriodLabels = mx.labelledSmallPeriods?.labels;
  const yearRowY = firstRowY + yearLabelsOffset(sx, smallPeriodLabels);

  return withPaintedBounds({
    type: "chart-axis",
    key: `x-period-axis-${subChart.i_pane}-${subChart.i_lane}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "x-period", ...identity.meta },
    ticks: [
      ...ticks,
      ...(smallPeriodLabels ?? []).map((label) =>
        labelled(label, firstRowY, true)
      ),
      ...mx.yearLabels.map((label) =>
        labelled(label, yearRowY, periodType === "year")
      ),
    ],
    axisLine: xAxisLine(
      axisY,
      gridRcd(
        subChart,
        axisRangeInsets(slots.clearance, "x", sg.gridLineStrokeWidth),
      ),
      axisSides,
      sg,
    ),
    tickStyle: axisTickStyle(sg),
    zIndex: Z_INDEX.AXIS,
  });
}

// Where along a value axis the axis line standing at each flush end of its
// range is centred, and undefined at an end that is not flush.
type FlushValueAxisEnds = {
  start: number | undefined;
  end: number | undefined;
};

// A value axis's tick stands at its value, but at a flush end on the axis
// line standing there, which marks the end in place of a grid line.
function onFlushEnd(
  i_tick: number,
  nTicks: number,
  flushEnds: FlushValueAxisEnds,
): number | undefined {
  return i_tick === 0
    ? flushEnds.start
    : i_tick === nTicks - 1
    ? flushEnds.end
    : undefined;
}

// A tick is as wide as the line marking its place: a grid line's, or at a
// flush end the axis line's.
function flushTickWidth(
  onAxisLine: number | undefined,
  sg: MergedGridStyle,
): { strokeWidth?: number } {
  return onAxisLine === undefined ? {} : { strokeWidth: sg.axisStrokeWidth };
}

function axisTickStyle(
  sg: MergedGridStyle,
): ChartAxisPrimitive["tickStyle"] {
  return {
    strokeColor: sg.axisColor,
    strokeWidth: sg.gridLineStrokeWidth,
    lineDash: "solid",
  };
}

// A flush end's tick label moves with its tick onto the axis line, beside
// the corner where the two axes' strips meet; where it would run past that
// corner's outer edge it slides inward along its axis until its edge stands
// at the pane's inner edge.
function slidInside(
  label: TickLabel,
  [from, to]: [number, number],
  along: "x" | "y",
): TickLabel {
  const box = labelBoxRcd(
    label.mText,
    label.position,
    label.alignH,
    label.alignV,
  );
  const [boxFrom, boxTo] = along === "x"
    ? [box.x(), box.rightX()]
    : [box.y(), box.bottomY()];
  const slide = Math.max(0, from - boxFrom) - Math.max(0, boxTo - to);
  return {
    ...label,
    position: along === "x"
      ? new Coordinates([label.position.x() + slide, label.position.y()])
      : new Coordinates([label.position.x(), label.position.y() + slide]),
  };
}

// The first y value axis stands left of the sub-charts and the second right
// of them, each the other's mirror: its axis line on the edge of its rect
// toward the sub-charts, its ticks and tick labels outward from it.
export function generateYValueAxisPrimitive(
  rc: RenderContext,
  subChart: Pick<SubChart, "rcd" | "axisSides" | "i_pane" | "i_tier">,
  clearance: OverhangClearance,
  yAxis: Extract<MeasuredYAxis, { type: "value" }>,
  yAxisRcd: RectCoordsDims,
  valueAxis: ChartValueAxis,
  gridStyle: MergedGridStyle,
  paneInnerRcd: RectCoordsDims,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const my = yAxis.info;
  const sy = yAxis.config.axisStyle;
  const sg = gridStyle;
  const { rcd, axisSides } = subChart;
  const identity = yAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_tier,
  );
  const [axisEdgeX, outward] = valueAxis === "first"
    ? [yAxisRcd.rightX(), -1]
    : [yAxisRcd.x(), 1];
  const axisX = axisEdgeX + outward * (sg.axisStrokeWidth / 2);
  const ticks: ChartAxisPrimitive["ticks"] = [];

  const tickValues = my.yAxisTickValues[subChart.i_tier];
  const tickPositions = getValueAxisTickPositions(
    rcd.y(),
    rcd.h(),
    tickValues.length,
    clearance,
    "y",
  );
  const flushEnds: FlushValueAxisEnds = {
    start: axisSides.bottom
      ? rcd.bottomY() + sg.axisStrokeWidth / 2
      : undefined,
    end: axisSides.top ? rcd.y() - sg.axisStrokeWidth / 2 : undefined,
  };

  // This goes down (from top to bottom, which is high values to low values)
  for (let i_tick = tickValues.length - 1; i_tick >= 0; i_tick--) {
    const tickValue = tickValues[i_tick];
    const onAxisLine = onFlushEnd(i_tick, tickValues.length, flushEnds);
    const tickY = onAxisLine ?? tickPositions[i_tick];
    const tickLabel = my.tickLabelFormatter(tickValue);
    const mTickLabel = rc.mText(tickLabel, sy.text.yValueAxisTickLabels, 9999);
    const label: TickLabel = {
      mText: mTickLabel,
      position: new Coordinates([
        axisEdgeX +
        outward * (sg.axisStrokeWidth + sy.tickLength + sy.tickLabelGap),
        tickY,
      ]),
      ...getValueAxisTickLabelAlignment(
        i_tick,
        tickValues.length,
        sy.tickLabelAlignment,
        valueAxis === "first" ? "left" : "right",
      ),
    };

    ticks.push({
      position: new Coordinates([axisX, tickY]),
      tickLine: {
        start: new Coordinates([
          axisEdgeX + outward * (sg.axisStrokeWidth + sy.tickLength),
          tickY,
        ]),
        end: new Coordinates([
          axisEdgeX + outward * sg.axisStrokeWidth,
          tickY,
        ]),
        ...flushTickWidth(onAxisLine, sg),
      },
      label: onAxisLine === undefined
        ? label
        : slidInside(label, [paneInnerRcd.y(), paneInnerRcd.bottomY()], "y"),
      value: tickValue,
    });
  }

  const mLabel = my.mAxisLabel;
  const axisLabel: ChartAxisPrimitive["axisLabel"] = mLabel === undefined
    ? undefined
    : valueAxis === "first"
    ? {
      mText: mLabel,
      position: new Coordinates([
        yAxisRcd.x() + my.tierHeaderAndLabelGapWidth,
        rcd.centerY(),
      ]),
      alignH: "left",
      alignV: "middle",
    }
    : {
      mText: mLabel,
      position: new Coordinates([yAxisRcd.rightX(), rcd.centerY()]),
      alignH: "right",
      alignV: "middle",
    };

  return withPaintedBounds({
    type: "chart-axis",
    key: `${
      valueAxis === "first" ? "" : "second-"
    }y-value-axis-${subChart.i_pane}-${subChart.i_tier}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "y-value", valueAxis, ...identity.meta },
    ticks,
    axisLine: yAxisLine(
      axisX,
      gridRcd(
        subChart,
        axisRangeInsets(clearance, "y", sg.gridLineStrokeWidth),
      ),
      axisSides,
      sg,
    ),
    tickStyle: axisTickStyle(sg),
    axisLabel,
    zIndex: Z_INDEX.AXIS,
  });
}

// The first x value axis stands below the sub-charts and the second above
// them, each the other's mirror: its axis line on the edge of its rect toward
// the sub-charts, its ticks and tick labels outward from it.
export function generateXValueAxisPrimitive(
  rc: RenderContext,
  subChart: Pick<SubChart, "rcd" | "axisSides" | "i_pane" | "i_lane">,
  clearance: OverhangClearance,
  xAxis: Extract<MeasuredXAxis, { type: "value" }>,
  valueAxis: ChartValueAxis,
  gridStyle: MergedGridStyle,
  paneInnerRcd: RectCoordsDims,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const { xAxisRcd, xValueAxisHeightInfo } = xAxis.info;
  const sx = xAxis.config.axisStyle;
  const sg = gridStyle;
  const { rcd, axisSides } = subChart;
  const identity = xAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_lane,
  );
  const [axisEdgeY, outward] = valueAxis === "first"
    ? [xAxisRcd.y(), 1]
    : [xAxisRcd.bottomY(), -1];
  const axisY = axisEdgeY + outward * (sg.axisStrokeWidth / 2);
  const ticks: ChartAxisPrimitive["ticks"] = [];

  const tickValues = xValueAxisHeightInfo.xAxisTickValues[subChart.i_lane];
  const tickPositions = getValueAxisTickPositions(
    rcd.x(),
    rcd.w(),
    tickValues.length,
    clearance,
    "x",
  );
  const flushEnds: FlushValueAxisEnds = {
    start: axisSides.left ? rcd.x() - sg.axisStrokeWidth / 2 : undefined,
    end: axisSides.right ? rcd.rightX() + sg.axisStrokeWidth / 2 : undefined,
  };

  for (let i_tick = 0; i_tick < tickValues.length; i_tick++) {
    const tickValue = tickValues[i_tick];
    const onAxisLine = onFlushEnd(i_tick, tickValues.length, flushEnds);
    const tickX = onAxisLine ?? tickPositions[i_tick];
    const tickLabel = xValueAxisHeightInfo.tickLabelFormatter(tickValue);
    const mTickLabel = rc.mText(tickLabel, sx.text.xValueAxisTickLabels, 9999);
    const label: TickLabel = {
      mText: mTickLabel,
      position: new Coordinates([
        tickX,
        axisEdgeY + outward * sg.axisStrokeWidth + outward * sx.tickLength +
        outward * sx.tickLabelGap,
      ]),
      ...getValueAxisTickLabelAlignment(
        i_tick,
        tickValues.length,
        sx.tickLabelAlignment,
        valueAxis === "first" ? "bottom" : "top",
      ),
    };

    ticks.push({
      position: new Coordinates([tickX, axisY]),
      tickLine: {
        start: new Coordinates([
          tickX,
          axisEdgeY + outward * sg.axisStrokeWidth,
        ]),
        end: new Coordinates([
          tickX,
          axisEdgeY + outward * sg.axisStrokeWidth + outward * sx.tickLength,
        ]),
        ...flushTickWidth(onAxisLine, sg),
      },
      label: onAxisLine === undefined
        ? label
        : slidInside(label, [paneInnerRcd.x(), paneInnerRcd.rightX()], "x"),
      value: tickValue,
    });
  }

  const mLabel = xValueAxisHeightInfo.mAxisLabel;
  const axisLabel: ChartAxisPrimitive["axisLabel"] = mLabel === undefined
    ? undefined
    : {
      mText: mLabel,
      position: new Coordinates([
        rcd.centerX(),
        valueAxis === "first"
          ? xAxisRcd.bottomY() - mLabel.dims.h()
          : xAxisRcd.y(),
      ]),
      alignH: "center",
      alignV: "top",
    };

  return withPaintedBounds({
    type: "chart-axis",
    key: `${
      valueAxis === "first" ? "" : "second-"
    }x-value-axis-${subChart.i_pane}-${subChart.i_lane}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "x-value", valueAxis, ...identity.meta },
    ticks,
    axisLine: xAxisLine(
      axisY,
      gridRcd(
        subChart,
        axisRangeInsets(clearance, "x", sg.gridLineStrokeWidth),
      ),
      axisSides,
      sg,
    ),
    tickStyle: axisTickStyle(sg),
    axisLabel,
    zIndex: Z_INDEX.AXIS,
  });
}

export function generateYTextAxisPrimitive(
  rc: RenderContext,
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  yAxis: Extract<MeasuredYAxis, { type: "text" }>,
  yAxisRcd: RectCoordsDims,
  gridStyle: MergedGridStyle,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const sy = yAxis.config.axisStyle;
  const sg = gridStyle;
  const { rcd, slots, axisSides } = subChart;
  const identity = yAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_tier,
  );
  const axisX = yAxisRcd.rightX() - sg.axisStrokeWidth / 2;
  const ticks: ChartAxisPrimitive["ticks"] = [];

  const tickX = yAxisRcd.rightX() - sg.axisStrokeWidth;
  const labelX = tickX - tickLabelDistance(sy, yAxis.info.tickLabelsPastTicks);
  const tickAt = categoryTickAt(
    slots,
    { start: axisSides.top, end: axisSides.bottom },
    [rcd.y(), rcd.bottomY()],
    sg,
  );
  const yTick = (tick: CategoryTick) => ({
    position: new Coordinates([axisX, tick.at]),
    tickLine: {
      start: new Coordinates([tickX - sy.tickLength, tick.at]),
      end: new Coordinates([tickX, tick.at]),
      ...tick.width,
    },
  });

  for (const [ordinal, i_value] of subChart.slotOrder.entries()) {
    const indicatorMember = yAxis.config.indicatorMembers[i_value];
    const label: TickLabel = {
      mText: rc.mText(
        indicatorMember.label,
        sy.text.yTextAxisTickLabels,
        yAxis.info.maxTickLabelW,
      ),
      position: new Coordinates([labelX, slotCoord(slots, ordinal + 0.5)]),
      alignH: "right",
      alignV: "middle",
    };
    ticks.push({
      ...yTick(tickAt(ordinal)),
      label,
      value: indicatorMember,
      ...tickIdentity(
        identity.coordinates,
        itemCoordinate(itemDataDimensions.indicator?.name, indicatorMember),
        label,
      ),
    });
  }

  if (slots.tickPosition !== "center") {
    ticks.push({ ...yTick(tickAt(subChart.nSlots)), value: "" });
  }

  return withPaintedBounds({
    type: "chart-axis",
    key: `y-text-axis-${subChart.i_pane}-${subChart.i_tier}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "y-text", ...identity.meta },
    ticks,
    axisLine: yAxisLine(axisX, rcd, axisSides, sg),
    tickStyle: axisTickStyle(sg),
    zIndex: Z_INDEX.AXIS,
  });
}

// An axis line runs across its rect, a value or a period axis's grid rect and
// a text axis's sub-chart, so it ends with the grid. At a flush end
// the axis line standing there marks the end in place of a grid line, so it
// runs on to that line's outer edge, whether or not the two meet.
function xAxisLine(
  axisY: number,
  rcd: RectCoordsDims,
  axisSides: AxisSides,
  sg: MergedGridStyle,
): ChartAxisPrimitive["axisLine"] {
  const a = sg.axisStrokeWidth;
  return axisLineOf([
    new Coordinates([rcd.x() - (axisSides.left ? a : 0), axisY]),
    new Coordinates([rcd.rightX() + (axisSides.right ? a : 0), axisY]),
  ], sg);
}

function yAxisLine(
  axisX: number,
  rcd: RectCoordsDims,
  axisSides: AxisSides,
  sg: MergedGridStyle,
): ChartAxisPrimitive["axisLine"] {
  const a = sg.axisStrokeWidth;
  return axisLineOf([
    new Coordinates([axisX, rcd.y() - (axisSides.top ? a : 0)]),
    new Coordinates([axisX, rcd.bottomY() + (axisSides.bottom ? a : 0)]),
  ], sg);
}

function axisLineOf(
  coords: Coordinates[],
  sg: MergedGridStyle,
): ChartAxisPrimitive["axisLine"] {
  return {
    coords,
    style: {
      strokeColor: sg.axisColor,
      strokeWidth: sg.axisStrokeWidth,
      lineDash: "solid",
    },
  };
}

type TickLabel = NonNullable<ChartAxisPrimitive["ticks"][number]["label"]>;

// An x-axis serves one lane of its pane, and every tier.
function xAxisIdentity(
  itemDataDimensions: ChartItemDataDimensions,
  i_pane: number,
  i_lane: number,
) {
  const paneMember = itemDataDimensions.pane?.members[i_pane];
  const laneMember = itemDataDimensions.lane?.members[i_lane];
  return {
    meta: { i_pane, i_lane, paneMember, laneMember },
    coordinates: [
      itemCoordinate(itemDataDimensions.pane?.name, paneMember),
      itemCoordinate(itemDataDimensions.lane?.name, laneMember),
    ],
  };
}

// A y-axis serves one tier of its pane, and every lane.
function yAxisIdentity(
  itemDataDimensions: ChartItemDataDimensions,
  i_pane: number,
  i_tier: number,
) {
  const paneMember = itemDataDimensions.pane?.members[i_pane];
  const tierMember = itemDataDimensions.tier?.members[i_tier];
  return {
    meta: { i_pane, i_tier, paneMember, tierMember },
    coordinates: [
      itemCoordinate(itemDataDimensions.pane?.name, paneMember),
      itemCoordinate(itemDataDimensions.tier?.name, tierMember),
    ],
  };
}

// A tick whose label names one member (an indicator, a period) stands for
// that member within its axis, and is hit on its label, which is drawn whole.
function tickIdentity(
  axisCoordinates: ItemCoordinate[],
  member: ItemCoordinate,
  label: TickLabel,
): NestedIdentity {
  const item = member === undefined
    ? undefined
    : buildItem([...axisCoordinates, member]);
  if (item === undefined) {
    return {};
  }
  return {
    item,
    part: "header",
    hitBounds: labelBoxRcd(
      label.mText,
      label.position,
      label.alignH,
      label.alignV,
    ),
  };
}
