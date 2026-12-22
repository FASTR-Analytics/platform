// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  CustomFigureStyle,
  DataDimension,
  FigureFitReport,
  FigureOverflowCause,
  Measured,
  MeasuredText,
  MergedChartStyleBase,
  Primitive,
  RectCoordsDims,
  Scene,
} from "./deps.ts";
import type { MeasuredSurrounds } from "./_surrounds/measure_surrounds.ts";
import type { ChartAxesConfig } from "./_axes/axis_configs.ts";
import type { MeasuredXAxis } from "./_axes/measure_x_axis.ts";
import type { MeasuredYAxis } from "./_axes/measure_y_axis.ts";
import type { PaneCategoryAxisSlots } from "./_axes/slot_layout.ts";
import type { ContentStyleMemo } from "./_content/content_style_memo.ts";
import type { PaneGrid } from "./dimension_helpers.ts";
import type { OverhangClearance, SubChartTextDataConfig } from "./types.ts";

export type { MeasuredSurrounds };

// Geometry produced by measurePane for one pane — used by getIdealHeight to
// invert the decomposition H = overhead(width) + nPaneRows×nTiers×uniformSubChartHeight.
export type PaneLayout = {
  uniformSubChartHeight: number;
  uniformSubChartWidth: number;
  topHeightForLaneHeaders: number;
  tierHeaderAndLabelGapHeight: number;
  yAxesWidth: number; // both y axes, strokes included — real value for min-width calc
  paneInnerWidth: number; // pane inner width — the y-text axis label wrap basis
  // The least sub-chart height and width at which the pane's value axes'
  // clearances hold everything drawn at their ends within their clamp, which
  // the floor holds: 0 along a direction no value axis runs.
  minValueClearanceSubChartHeight: number;
  minValueClearanceSubChartWidth: number;
  // The least slot extent at which each centre label the pane's bars draw,
  // its bar long enough for it along the value axis, fits across its bar: for
  // each such label, the slot extent at which computeBarThicknesses, with its
  // sub-chart's own bar series count, gives a bar as thick as the label's need
  // across; no slot extent where maxBarThickness is thinner than that need. It
  // is 0 where no label counts, and on a pane with no category axis.
  minCenterLabelSlotExtent: number;
  // A category-and-value pane's category axis, whose clearance the floor
  // holds at the floor's slot extent and the panes' shared slot extent holds
  // too.
  categoryAxis?: PaneCategoryAxisSlots;
  // Proportional tier-or-lane layout (when active): this pane's visible slot total
  // (Σ over tiers or lanes of visible indicator counts) and visible tier-or-lane count. The
  // pane's free category-axis extent is reconstructible as uniformSubChart* × nTiersOrLanes;
  // the chart-level panes solve reads these from pass-1 probe layouts.
  nProportionalSlots?: number;
  nProportionalTiersOrLanes?: number;
  // Set by measureChart's panes-mode pass 2: pane extents along this direction
  // are proportional to slot totals at a shared chart-global slotExtent. The
  // sizing helpers switch their decomposition on this flag ("height" = OH
  // pane heights, "width" = OV pane widths).
  proportionalPanesDirection?: "width" | "height";
};

// A pane's tiers or lanes along its category axis (tiers on OH, lanes on OV),
// each its slots, its stroke reserves and its category clearances at the one
// slot extent they share, slotExtent. Under proportional.tiersOrLanes each
// shows its own visible indicators, and tiers or lanes with no visible
// indicators in this pane are dropped (never asserted against; empty tiers or
// lanes are legitimate data); otherwise each shows the pane's. tierOrLaneIndices
// holds GLOBAL tier-or-lane indices in tier or lane order; visibleIndicators,
// tierOrLaneExtents and clearances are parallel to it; every data lookup keeps
// global indices, only positions use tier-or-lane-local ordinals.
export type PaneTierOrLaneLayout = {
  tierOrLaneDimension: "tier" | "lane";
  tierOrLaneIndices: number[];
  visibleIndicators: number[][];
  slotExtent: number;
  tierOrLaneExtents: number[];
  clearances: OverhangClearance[];
};

// A pane's tiers or lanes laid out by their own slot counts, before their
// slot extent is known.
export type ProportionalTiersOrLanes = Pick<
  PaneTierOrLaneLayout,
  "tierOrLaneDimension" | "tierOrLaneIndices" | "visibleIndicators"
>;

// A chart's tiers or lanes along its category axis, worked out once for each
// measure of the chart and not in each pane's measure: each pane's; each
// distinct list of the slot counts a pane's tiers or lanes show, where they
// show a slot; and the narrowest slot extent those lists take in the extent a
// pane lays its tiers or lanes out in, keyed by its uniform sub-chart extent,
// its count of tiers or lanes and their spacing, so the panes laid out in one
// extent lay each list out once. Empty on a chart with no category axis.
export type ChartTiersOrLanes = {
  byPane: ProportionalTiersOrLanes[];
  distinctSlotCounts: number[][];
  narrowestSlotExtents: Map<string, number>;
};

export type SimplifiedChartConfig<
  TData,
  TStyle extends MergedChartStyleBase,
> = {
  customFigureStyle: CustomFigureStyle;
  mergedStyle: TStyle;
  transformedData: TData;
  dataDimensions: {
    // With no prop there is no dimension; a timeseries has no indicator dimension, its
    // period being the x-axis.
    pane?: DataDimension;
    tier?: DataDimension;
    lane?: DataDimension;
    series?: DataDimension;
    indicator?: DataDimension;
  };
  masks?: {
    // Per-pane masks (global indices, array order = slot order). Absent =
    // balanced and no value sort (every pane shows the full global set in
    // storage order). Only the categorical-direction dims are ever masked:
    // indicators + lanes on ChartOV, indicators + tiers on ChartOH.
    visibleIndicatorsByPane?: number[][];
    visibleTiersByPane?: number[][];
    visibleLanesByPane?: number[][];
    // Per-(pane, tier or lane) visible indicator subsets for proportional tier or lane
    // layout, indexed [pane][GLOBAL tier-or-lane index][global indicator indices].
    // Presence enables proportional tier-or-lane extents (a tier on ChartOH,
    // lane on ChartOV).
    visibleIndicatorsByPaneTierOrLane?: number[][][];
    // Cross-pane proportional pane sizing requested (proportional.panes).
    proportionalPanes?: boolean;
  };
  axes: ChartAxesConfig;
  subChartTexts?: SubChartTextDataConfig[];
  // Resolved by the caller (resolvePaneGrid at the applied fit scale and the
  // frame width), never here: the measured content width would not match
  // the fit decision's estimate.
  paneGrid: PaneGrid;
  // Shared by a measure's probes and its draw at one scale, so each content
  // style function is asked once for each info; a chart measured without one
  // asks its functions afresh.
  contentStyleMemo?: ContentStyleMemo;
};

export type MeasurePaneConfig<TData> = {
  i_pane: number;
  geometry: {
    outerRcd: RectCoordsDims;
    innerRcd: RectCoordsDims;
  };
  paneHeader?: MeasuredText;
  // Chart-global slot thickness threaded in by measureChart's panes-mode
  // pass 2. Absent = measurePane solves its own per-pane slotExtent locally
  // (tiers-or-lanes mode, and every pass-1/layoutOnly probe).
  slotExtent?: number;
  chartTiersOrLanes: ChartTiersOrLanes;
  figureBackground: string;
  chart: SimplifiedChartConfig<TData, MergedChartStyleBase>;
};

export type MeasuredAxes =
  | {
    kind: "category-and-value";
    orientation: "vertical";
    x: Extract<MeasuredXAxis, { type: "text" | "period" }>;
    y: Extract<MeasuredYAxis, { type: "value" }>;
    secondY?: Extract<MeasuredYAxis, { type: "value" }>;
  }
  | {
    kind: "category-and-value";
    orientation: "horizontal";
    x: Extract<MeasuredXAxis, { type: "value" }>;
    y: Extract<MeasuredYAxis, { type: "text" }>;
    secondX?: Extract<MeasuredXAxis, { type: "value" }>;
  }
  | {
    kind: "value-and-value";
    x: Extract<MeasuredXAxis, { type: "value" }>;
    y: Extract<MeasuredYAxis, { type: "value" }>;
  }
  | { kind: "none"; xAxisRcd: RectCoordsDims };

// The causes of what a figure's body lays out that does not fit its place: a
// pie's slots, a map's sub-charts and the figures a diagram embeds.
export type BodyOverflowCause = Extract<
  FigureOverflowCause,
  { where: "slot" | "sub-chart" | "element" }
>;

// What measuring a figure gives. `scene` and `measuredSurrounds` are in the
// figure's DU, the corner of `bounds` at the origin, and `renderFigure` draws
// the scene at that corner. `floorOverflowCauses` are the causes the fit search
// names for its floor.
export type MeasuredFigureBase<TInputs> = Measured<TInputs> & {
  scene: Scene;
  fitReport: FigureFitReport;
  floorOverflowCauses: Extract<FigureOverflowCause, { where: "figure" }>[];
  bodyOverflowCauses: BodyOverflowCause[];
  measuredSurrounds: MeasuredSurrounds;
};

// A chart's body laid out at one scale: its primitives and the causes of what
// it lays out that does not fit its place, with the detail its renderer and its
// probes read.
export type MeasuredChartLayout<TData, TStyle> = {
  primitives: Primitive[];
  overflowCauses: BodyOverflowCause[];
  paneLayouts: PaneLayout[];
  transformedData: TData;
  mergedStyle: TStyle;
};
