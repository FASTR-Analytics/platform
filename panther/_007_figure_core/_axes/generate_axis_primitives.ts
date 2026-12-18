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
import { gridRcd, periodAxisInsets, valueAxisInsets } from "./grid_lines.ts";
import type { MeasuredXAxis } from "./measure_x_axis.ts";
import type { MeasuredYAxis } from "./measure_y_axis.ts";
import {
  centeredLineWidth,
  type FlushEnds,
  slotCoord,
  type SlotLayout,
} from "./slot_layout.ts";
import { getValueAxisTickPositions } from "./value_axis_tick_positions.ts";
import {
  getLargePeriodLabel,
  getSmallPeriodLabelIfAny,
  isLargePeriod,
  labelFitsSpan,
  pickLargeLabelForm,
  shouldLabelYear,
} from "./x_period/helpers.ts";
import { measureYearCenteredLabel } from "./x_period/measure.ts";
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
  const centered = slots.tickPlacement === "center";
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
      position: new Coordinates([
        slotCoord(slots, ordinal + 0.5),
        centered
          ? tickY + sx.tickLength + sx.tickLabelGap
          : tickY + sx.tickLabelGap,
      ]),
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

  if (!centered) {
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
    if (slots.tickPlacement === "center") {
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

// How far a tick reaches each way along its axis from where it stands.
function halfWidthOf(tick: CategoryTick, sg: MergedGridStyle): number {
  return (tick.width.strokeWidth ?? sg.gridLineStrokeWidth) / 2;
}

export function generateXPeriodAxisPrimitive(
  rc: RenderContext,
  subChart: Extract<SubChart, { kind: "category-and-value" }>,
  xAxis: Extract<MeasuredXAxis, { type: "period" }>,
  gridStyle: MergedGridStyle,
  itemDataDimensions: ChartItemDataDimensions,
): ChartAxisPrimitive {
  const mx = xAxis.info;
  const sx = xAxis.config.axisStyle;
  const sg = gridStyle;
  const { periodType, fiscalYear, timeMin, nTimePoints } = xAxis.config;
  const { rcd, slots, axisSides } = subChart;
  const identity = xAxisIdentity(
    itemDataDimensions,
    subChart.i_pane,
    subChart.i_lane,
  );

  const axisY = mx.xAxisRcd.y() + sg.axisStrokeWidth / 2;
  const ticks: ChartAxisPrimitive["ticks"] = [];
  const tickY = mx.xAxisRcd.y() + sg.axisStrokeWidth;
  // Every time point that gets a label gets a tick in the same iteration, so
  // the label goes to the most recent tick, the tick at its period.
  const labelLastTick = (label: TickLabel, periodId: number) => {
    ticks[ticks.length - 1] = {
      ...ticks[ticks.length - 1],
      label,
      ...tickIdentity(
        identity.coordinates,
        periodCoordinate(xAxis.config.dimension, periodId),
        label,
      ),
    };
  };

  const tickAt = categoryTickAt(
    slots,
    { start: axisSides.left, end: axisSides.right },
    [rcd.x(), rcd.rightX()],
    sg,
  );
  const periodTick = (
    tick: CategoryTick,
    toY: number,
    value: number | "",
  ): ChartAxisPrimitive["ticks"][number] => ({
    position: new Coordinates([tick.at, tickY]),
    tickLine: {
      start: new Coordinates([tick.at, tickY]),
      end: new Coordinates([tick.at, toY]),
      ...tick.width,
    },
    value,
  });

  // Full-height ticks bound the year-label spans, each span running from one
  // tick's edge to the next's. With boundaryTicksEveryYear every year start
  // gets one and spans are single years (labelled every Nth); otherwise only
  // labelled starts get one and each span covers N years. The axis's far end
  // gets one too, where its far-end grid line stands.
  let prevLargeTick:
    | { from: number; periodId: number; i_value: number }
    | undefined = undefined;
  const yearSpans: {
    from: number;
    to: number;
    periodId: number;
    nPoints: number;
  }[] = [];

  // Loop through time points
  for (let i_value = 0; i_value < nTimePoints; i_value++) {
    const time = timeMin + i_value;
    const periodId = getPeriodIdFromTime(time, periodType);
    const centerX = slotCoord(slots, i_value + 0.5);
    const isYearStart = mx.periodAxisType !== "year-centered" &&
      (i_value === 0 || isLargePeriod(periodId, periodType, sx.calendar));
    const isLargeTick = isYearStart &&
      (i_value === 0 || mx.boundaryTicksEveryYear ||
        shouldLabelYear(
          periodId,
          periodType,
          mx.yearSkipInterval,
          sx.calendar,
        ));

    if (isLargeTick) {
      // Large tick (year boundary) - full height
      const tick = tickAt(i_value);
      ticks.push(periodTick(tick, mx.xAxisRcd.bottomY(), periodId));
      if (prevLargeTick !== undefined) {
        yearSpans.push({
          from: prevLargeTick.from,
          to: tick.at - halfWidthOf(tick, sg),
          periodId: prevLargeTick.periodId,
          nPoints: i_value - prevLargeTick.i_value,
        });
      }
      prevLargeTick = {
        from: tick.at + halfWidthOf(tick, sg),
        periodId,
        i_value,
      };
    } else if (
      mx.periodAxisSmallTickH !== "none" &&
      (mx.periodAxisType !== "year-centered" ||
        i_value % mx.yearSkipInterval === 0)
    ) {
      // Small tick (month/quarter), or year-centered: centered ticks
      ticks.push(
        periodTick(
          tickAt(i_value),
          tickY + mx.periodAxisSmallTickH,
          periodId,
        ),
      );
    }

    // Small period labels (months/quarters) - render for ALL periods
    const smallLabel = getSmallPeriodLabelIfAny(
      periodId,
      mx.periodAxisType,
      sx.calendar,
    );
    if (smallLabel && mx.periodAxisSmallTickH !== "none") {
      if (mx.periodAxisType !== "year-centered") {
        const mText = rc.mText(
          smallLabel,
          sx.text.xPeriodAxisTickLabels,
          slots.slotExtent,
        );
        const labelPos = new Coordinates([
          centerX,
          tickY + sx.periodLabelSmallTopPadding,
        ]);
        labelLastTick({
          mText,
          position: labelPos,
          alignH: "center",
          alignV: "top",
        }, periodId);
      } else {
        // Year-centered: label every Nth
        if (i_value % mx.yearSkipInterval === 0) {
          const labelPos = new Coordinates([
            centerX,
            tickY + mx.periodAxisSmallTickH + sx.periodLabelSmallTopPadding,
          ]);
          labelLastTick({
            mText: measureYearCenteredLabel(rc, mx, xAxis.config, periodId),
            position: labelPos,
            alignH: "center",
            alignV: "top",
          }, periodId);
        }
      }
    }
  }

  if (mx.periodAxisType !== "year-centered") {
    const farEnd = tickAt(nTimePoints);
    ticks.push(periodTick(farEnd, mx.xAxisRcd.bottomY(), ""));
    if (prevLargeTick !== undefined) {
      yearSpans.push({
        from: prevLargeTick.from,
        to: farEnd.at - halfWidthOf(farEnd, sg),
        periodId: prevLargeTick.periodId,
        nPoints: nTimePoints - prevLargeTick.i_value,
      });
    }
  }

  // Year labels, one per labelled span, starting labelGap right of the span's
  // boundary tick: the tick marks the instant the year begins and the label
  // reads onward from it. Under boundaryTicksEveryYear only every Nth year is
  // labelled; otherwise every span is (its left tick was placed on label
  // parity, except the axis start, which keeps its label as the reader's
  // anchor). One form serves the whole axis: the widest that fits every span
  // able to take at least the shortest form. A span too narrow even for that,
  // a sliver of a partial year at either edge, goes unlabelled rather than
  // dragging the form down.
  const shortestFormW = mx.largeLabelForms[mx.largeLabelForms.length - 1].w;
  const labelledYearSpans = yearSpans
    .map((yearSpan) => ({
      ...yearSpan,
      labelX: yearSpan.from + mx.labelGap,
      roomW: yearSpan.to - yearSpan.from - mx.labelGap,
    }))
    .filter((yearSpan) =>
      (!mx.boundaryTicksEveryYear ||
        shouldLabelYear(
          yearSpan.periodId,
          periodType,
          mx.yearSkipInterval,
          sx.calendar,
        )) &&
      labelFitsSpan(shortestFormW, yearSpan.roomW)
    );
  const form = pickLargeLabelForm(
    mx.labelSpan,
    Math.min(...labelledYearSpans.map((yearSpan) => yearSpan.roomW)),
    mx.labelGap,
    mx.largeLabelForms,
  );
  for (const yearSpan of labelledYearSpans) {
    const mText = rc.mText(
      getLargePeriodLabel(yearSpan.periodId, form, periodType, fiscalYear),
      sx.text.xPeriodAxisTickLabels,
      Number.POSITIVE_INFINITY,
    );
    if (!labelFitsSpan(mText.dims.w(), yearSpan.roomW)) {
      continue;
    }
    const labelPos = new Coordinates([
      yearSpan.labelX,
      mx.xAxisRcd.bottomY() - mText.dims.h(),
    ]);
    const label: TickLabel = {
      mText,
      position: labelPos,
      alignH: "left",
      alignV: "top",
    };
    // Pseudo-tick carrying the label (no tick line). A span of one annual
    // time point names that year; any other span spans several time points
    // and names none.
    ticks.push({
      position: labelPos,
      label,
      value: yearSpan.periodId,
      ...(periodType === "year" && yearSpan.nPoints === 1
        ? tickIdentity(
          identity.coordinates,
          periodCoordinate(xAxis.config.dimension, yearSpan.periodId),
          label,
        )
        : {}),
    });
  }

  return withPaintedBounds({
    type: "chart-axis",
    key: `x-period-axis-${subChart.i_pane}-${subChart.i_lane}`,
    item: buildItem(identity.coordinates),
    meta: { axisType: "x-period", ...identity.meta },
    ticks,
    axisLine: xAxisLine(
      axisY,
      gridRcd(
        subChart,
        periodAxisInsets(slots, sg.gridLineStrokeWidth),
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
        valueAxisInsets(clearance, "y", sg.gridLineStrokeWidth),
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
        valueAxisInsets(clearance, "x", sg.gridLineStrokeWidth),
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
      position: new Coordinates([
        tickX - sy.tickLength - sy.tickLabelGap,
        slotCoord(slots, ordinal + 0.5),
      ]),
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

  if (slots.tickPlacement !== "center") {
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
