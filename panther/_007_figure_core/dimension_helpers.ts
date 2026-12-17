// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  measureWidestWord,
  type MergedChartStyleBase,
  type MergedGridStyle,
  type MergedXValueAxisStyle,
  type MergedYValueAxisStyle,
  type RenderContext,
  type TextInfoUnkeyed,
} from "./deps.ts";
import type { ChartComponentSizes } from "./chart_size_helpers.ts";
import type {
  CategoryAxisMarking,
  CategoryTickPlacement,
} from "./_axes/slot_layout.ts";

// Strings measured in place of real content when sizing before data is laid
// out: wide enough to stand in for the typical case, not the worst.
export const SIZING_SAMPLE = {
  sixDigits: "999,999",
  valueAxisTickWide: "100,000",
  valueAxisTickPct: "100%",
  textTick: "Category",
  periodTick: "2024",
  chartHeader: "Region 001",
} as const;

export type PaneGrid = { nCols: number; nRows: number };

export function computeNRows(n: number, nCols: number): number {
  return Math.ceil(n / nCols);
}

export type SubChartOuterInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

// What places a chart's axes around its sub-charts: every arm of
// ChartAxesConfig is one.
export type ChartAxesPlacement =
  | { kind: "none" }
  | { kind: "value-and-value" }
  | { kind: "category-and-value"; orientation: "vertical"; secondY?: object }
  | {
    kind: "category-and-value";
    orientation: "horizontal";
    secondX?: object;
  };

// The room a pane keeps between its sub-charts and its inner edge on each
// side: the tiers' or lanes' padding. A chart with axes draws every grid line
// within its sub-chart, so that is all. A chart with no axes keeps half its
// grid line stroke too, by which its plot area grows its sub-chart
// (`subChartPlotArea`).
export function calculateSubChartOuterInsets(
  style: MergedChartStyleBase,
  axes: ChartAxesPlacement,
): SubChartOuterInsets {
  const halfStroke = axes.kind === "none"
    ? style.grid.gridLineStrokeWidth / 2
    : 0;
  return {
    top: style.tiers.paddingTop + halfStroke,
    right: style.lanes.paddingRight + halfStroke,
    bottom: style.tiers.paddingBottom + halfStroke,
    left: style.lanes.paddingLeft + halfStroke,
  };
}

function secondValueAxisSide(
  axes: ChartAxesPlacement,
): "top" | "right" | undefined {
  if (axes.kind !== "category-and-value") return undefined;
  if (axes.orientation === "vertical") {
    return axes.secondY === undefined ? undefined : "right";
  }
  return axes.secondX === undefined ? undefined : "top";
}

// The sides of a sub-chart an axis line stands against with nothing between:
// the axis line takes the place of that side's grid line, and an axis's end
// at that side is a flush end.
export type AxisSides = Record<"top" | "right" | "bottom" | "left", boolean>;

// A pane's sides, read from its style and its axes' placement before
// anything is measured, so no position decides a side. Tier headers above
// the sub-charts stand between a second x axis and the first tier. An axis
// line of no width takes the place of no grid line, so it stands against no
// side.
export function paneAxisSides(
  style: MergedChartStyleBase,
  axes: ChartAxesPlacement,
  tierHeadersAbove: boolean,
): AxisSides {
  if (axes.kind === "none" || style.grid.axisStrokeWidth <= 0) {
    return { top: false, right: false, bottom: false, left: false };
  }
  const secondSide = secondValueAxisSide(axes);
  return {
    top: secondSide === "top" && style.tiers.paddingTop === 0 &&
      !tierHeadersAbove,
    right: secondSide === "right" && style.lanes.paddingRight === 0,
    bottom: style.tiers.paddingBottom === 0,
    left: style.lanes.paddingLeft === 0,
  };
}

// What a pane's category axis draws to mark its slots. It runs along the
// pane's width on a vertical chart, from the left, and along its height on a
// horizontal one, from the top, so its first tier's or lane's start and its
// last one's end are flush where those sides are, and each tier's or lane's
// right end or top end makes room where it is not flush.
export function categoryAxisMarking(
  tickPlacement: CategoryTickPlacement,
  grid: Pick<MergedGridStyle, "gridLineStrokeWidth" | "tickStrokeWidth">,
  sides: AxisSides,
  along: "width" | "height",
): CategoryAxisMarking {
  return {
    tickPlacement,
    gridLineStrokeWidth: grid.gridLineStrokeWidth,
    tickStrokeWidth: grid.tickStrokeWidth,
    flush: along === "width"
      ? { start: sides.left, end: sides.right }
      : { start: sides.top, end: sides.bottom },
    roomEnd: along === "width" ? "end" : "start",
  };
}

export function subChartAxisSides(
  pane: AxisSides,
  place: { tierOrdinal: number; laneOrdinal: number },
  shown: { nTiers: number; nLanes: number },
): AxisSides {
  return {
    top: pane.top && place.tierOrdinal === 0,
    right: pane.right && place.laneOrdinal === shown.nLanes - 1,
    bottom: pane.bottom && place.tierOrdinal === shown.nTiers - 1,
    left: pane.left && place.laneOrdinal === 0,
  };
}

// One grid column at its legibility floor: a pane's sub-charts across its
// lanes, the lane gaps, the sub-charts' outer insets and its y axes.
// yAxesWidth and minSubChartWidth default to the sample estimate; a
// probe-based caller passes the real y axes' width and a sub-chart as wide as
// an x value axis's clearance needs.
export function calculateColumnMinWidth(
  info: ChartComponentSizes,
  yAxesWidth: number = info.minYAxesWidth,
  minSubChartWidth: number = info.minSubChartWidth,
): number {
  return minSubChartWidth * info.nLanes +
    (info.nLanes - 1) * info.mergedStyle.lanes.gapX +
    info.subChartOuterInsets.left + info.subChartOuterInsets.right +
    yAxesWidth;
}

// Under panes.nCols "auto", the grid packs as many columns as the frame's
// available width holds at max(column floor, panes.minWidth), clamped to
// [1, nPanes]. Resolved once per (fit scale, frame width) and handed to
// every consumer, so the fit search, the ideal height and the measure agree.
// minSubChartWidth defaults to the sample floor's; a probe-based caller
// passes a sub-chart as wide as an x value axis's clearance needs.
export function resolvePaneGrid(
  info: ChartComponentSizes,
  frameWidth: number,
  minSubChartWidth: number = info.minSubChartWidth,
): PaneGrid {
  const nPanes = info.nPanes;
  const { nCols, minWidth, gapX } = info.mergedStyle.panes;
  if (nCols !== "auto") return { nCols, nRows: computeNRows(nPanes, nCols) };
  const available = frameWidth - info.surroundsMinWidth.besideBody;
  const columnTarget = Math.max(
    calculateColumnMinWidth(info, info.minYAxesWidth, minSubChartWidth),
    minWidth,
  );
  const fit = Math.floor((available + gapX) / (columnTarget + gapX));
  const nFitCols = Math.max(1, Math.min(nPanes, fit));
  return { nCols: nFitCols, nRows: computeNRows(nPanes, nFitCols) };
}

// A value axis's label wraps along its axis, so the floor's sub-chart holds
// the widest word of each value axis's label beside two tick labels.
export function calculateMinSubChartHeight(
  rc: RenderContext,
  yValueAxisStyle: MergedYValueAxisStyle,
  axisLabels: {
    axisLabel: string | undefined;
    axisStyle: MergedYValueAxisStyle;
  }[],
): number {
  const tickLabelHeight = rc.mText(
    SIZING_SAMPLE.sixDigits,
    yValueAxisStyle.text.yValueAxisTickLabels,
    Infinity,
  ).dims.h();
  // 2 tick labels + 2× spacing between them
  return Math.max(
    tickLabelHeight * 4,
    ...axisLabels.map(({ axisLabel, axisStyle }) =>
      measureWidestWord(rc, axisLabel, axisStyle.text.yValueAxisLabel)
    ),
  );
}

export function calculateMinSubChartWidth(
  rc: RenderContext,
  xValueAxisStyle: MergedXValueAxisStyle,
  axisLabels: {
    axisLabel: string | undefined;
    axisStyle: MergedXValueAxisStyle;
  }[],
): number {
  const tickLabelWidth = rc.mText(
    SIZING_SAMPLE.sixDigits,
    xValueAxisStyle.text.xValueAxisTickLabels,
    Infinity,
  ).dims.w();
  // Mirror of calculateMinSubChartHeight: 2 tick labels + 2× spacing
  return Math.max(
    tickLabelWidth * 4,
    ...axisLabels.map(({ axisLabel, axisStyle }) =>
      measureWidestWord(rc, axisLabel, axisStyle.text.xValueAxisLabel)
    ),
  );
}

// Legibility floor for figures whose sub-chart contains no axis — only data
// labels (the charts with no axes: map, pie). Both extents come from this one
// call: their sub-charts have no axis direction to distinguish, and a pie's
// radius is min(w, h) / 2 of its slot, so width and height are the same
// quantity.
//
// The multiplier is a CALIBRATION, not a derivation. The value-axis siblings
// above use 4 because "2 tick labels + 2× spacing" is a real geometry; a
// label-only sub-chart has no such stack. 3 reproduces the hand-tuned 50 that
// map shipped with (17pt label height × 3 = 51 at the default style), so this
// preserves the calibration while fixing what was actually wrong with it:
// it was a magic number, and being a literal it did not shrink with the style
// scale — so shrink-to-fit could never lower a map's floor.
export function calculateMinLabelSubChartExtent(
  rc: RenderContext,
  dataLabelsTextStyle: TextInfoUnkeyed,
): number {
  const labelHeight = rc.mText(
    SIZING_SAMPLE.sixDigits,
    dataLabelsTextStyle,
    Infinity,
  ).dims
    .h();
  return labelHeight * 3;
}

export function estimateChartHeaderHeight(
  rc: RenderContext,
  headerTextStyle: TextInfoUnkeyed,
): number {
  return rc.mText(
    SIZING_SAMPLE.chartHeader,
    headerTextStyle,
    CHART_HEADER_SAMPLE_MAX_W,
  ).dims.h();
}

// Piecewise-linear formula with cumulative-marginal slopes matching the four
// existing multipliers (1.0 / 0.5 / 0.2 / 0.1) but applied to incremental
// points so g(n) is strictly monotone non-decreasing in nTimePoints.
//
// Breakpoints:    n ≤ 5         → g(n) = n
//                5 < n ≤ 20    → g(n) = 2.5 + 0.5n
//                20 < n ≤ 30   → g(n) = 8.5 + 0.2n
//                n > 30        → g(n) = 11.5 + 0.1n
//
// Continuity verified at each breakpoint: g(5)=5, g(20)=12.5, g(30)=14.5.
const TS_MIN_WIDTH_BREAKPOINTS = [
  { threshold: 5, slope: 1.0, intercept: 0 },
  { threshold: 20, slope: 0.5, intercept: 2.5 },
  { threshold: 30, slope: 0.2, intercept: 8.5 },
  { threshold: Infinity, slope: 0.1, intercept: 11.5 },
] as const;

export function calculateTimeseriesMinSubChartWidth(
  nTimePoints: number,
  tickLabelHeight: number,
): number {
  for (const { threshold, slope, intercept } of TS_MIN_WIDTH_BREAKPOINTS) {
    if (nTimePoints <= threshold) {
      return (intercept + slope * nTimePoints) * tickLabelHeight;
    }
  }
  // Unreachable (last threshold is Infinity) but needed for TS exhaustiveness.
  return nTimePoints * tickLabelHeight * 0.1;
}

const CHART_HEADER_SAMPLE_MAX_W = 400;
