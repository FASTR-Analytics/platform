// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MergedChartStyleBase,
  MergedXValueAxisStyle,
  MergedYValueAxisStyle,
  RenderContext,
  TextInfoUnkeyed,
} from "./deps.ts";
import type { ChartComponentSizes } from "./chart_size_helpers.ts";

// Strings measured in place of real content when sizing before data is laid
// out: wide enough to stand in for the typical case, not the worst.
export const SIZING_SAMPLE = {
  sixDigits: "999,999",
  valueAxisTickWide: "100,000",
  valueAxisTickPct: "100%",
  textTick: "Category",
  periodTick: "2024",
  paneHeader: "Region 001",
} as const;
export const PANE_HEADER_SAMPLE_MAX_W = 400;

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
// side: the tiers' or lanes' padding, and half the grid line stroke where no
// axis stands on that side. An outer grid line is centred on its sub-chart's
// edge, and an axis's rect takes that half under its own line, so each
// sub-chart's grid paints inside its pane. A chart with axes has its first y
// axis left of the sub-charts and its first x axis below them, and a second
// value axis right of them on a vertical chart and above them on a
// horizontal one.
export function calculateSubChartOuterInsets(
  style: MergedChartStyleBase,
  axes: ChartAxesPlacement,
): SubChartOuterInsets {
  const halfStroke = style.grid.gridLineStrokeWidth / 2;
  const unlessAxis = (axisStands: boolean) => axisStands ? 0 : halfStroke;
  const hasAxes = axes.kind !== "none";
  const secondValueAxisOrientation = axes.kind === "category-and-value" &&
      (axes.orientation === "vertical"
        ? axes.secondY !== undefined
        : axes.secondX !== undefined)
    ? axes.orientation
    : undefined;
  return {
    top: style.tiers.paddingTop +
      unlessAxis(secondValueAxisOrientation === "horizontal"),
    right: style.lanes.paddingRight +
      unlessAxis(secondValueAxisOrientation === "vertical"),
    bottom: style.tiers.paddingBottom + unlessAxis(hasAxes),
    left: style.lanes.paddingLeft + unlessAxis(hasAxes),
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

// The widest run of a text that cannot break: wrapped at no width, each run
// stands on a line of its own.
function measureWidestWord(
  rc: RenderContext,
  text: string | undefined,
  ti: TextInfoUnkeyed,
): number {
  return text ? rc.mText(text, ti, 0).dims.w() : 0;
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
// tickLabelHeight is the height of the period tick-label text (basis reused
// from the surrounding xAxisTickH measurement in get_size_info.ts).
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
