// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type CustomFigureStyle,
  isOverflow,
  type MembersAlongAxis,
  memoizeByScale,
  type MergedChartStyleBase,
  RectCoordsDims,
  type RenderContext,
  settleMinWidth,
  type SizeConstraints,
} from "./deps.ts";
import type { FigureInputsBase } from "./types.ts";
import type { LegendInput } from "./_legend/scale_legend_types.ts";
import type { LegendSeries } from "./_legend/types.ts";
import { measureFigure } from "./measure_figure.ts";
import type {
  MeasuredChartLayout,
  MeasuredFigureBase,
  PaneLayout,
} from "./measure_types.ts";
import {
  categoryAxisExtentHolding,
  type CategoryAxisMarking,
  paneCategoryAxisExtent,
  slotExtentHolding,
  strokeReservesOf,
  tierOrLaneSlots,
} from "./_axes/slot_layout.ts";
import {
  type ContentStyleMemo,
  createContentStyleMemo,
} from "./_content/content_style_memo.ts";
import { resolveFigureFloorScale } from "./autofit.ts";
import {
  type MeasuredSurrounds,
  measureSurrounds,
  minWidthWithSurrounds,
  type SurroundsMinWidth,
} from "./_surrounds/measure_surrounds.ts";
import { PROBE_HEIGHT } from "./_surrounds/sizing_surrounds.ts";
import {
  type AxisSides,
  calculateColumnMinWidth,
  categoryAxisMarking,
  type PaneGrid,
  resolvePaneGrid,
  type SubChartOuterInsets,
} from "./dimension_helpers.ts";

// Max per-pane visible member count (indicators, tiers, or lanes) under
// unbalanced membership; the global count when balanced (mask absent).
// Intrinsic sizing reserves space for the fullest pane instead of the
// global union.
export function maxNVisible(
  visibleByPane: number[][] | undefined,
  nGlobal: number,
): number {
  if (!visibleByPane || visibleByPane.length === 0) {
    return nGlobal;
  }
  let max = 0;
  for (const visible of visibleByPane) {
    if (visible.length > max) {
      max = visible.length;
    }
  }
  return max;
}

// Proportional tier-or-lane layout: the fullest pane's category-axis extent
// by layout alone, Σ over its tiers or lanes of (visible slots × slotExtent),
// their stroke reserves and what the axis draws at each end that is not flush
// (`paneCategoryAxisExtent`). Tiers or lanes with no visible indicators are
// dropped (empty tier-or-lane policy). Callers divide by their reported
// tier-or-lane count so the uniform decomposition (× nTiersOrLanes) recovers
// the pane total.
export function maxProportionalPaneCategoryAxisExtent(
  visibleByPaneTierOrLane: number[][][],
  slotExtent: number,
  marking: CategoryAxisMarking,
): number {
  return Math.max(
    0,
    ...visibleByPaneTierOrLane.map((tiersOrLanes) =>
      paneCategoryAxisExtent(
        marking,
        tiersOrLanes.filter((b) => b.length > 0).map((b) => b.length),
        slotExtent,
      )
    ),
  );
}

// Proportional tier-or-lane layout: the true ragged slot total, Σ over all
// (pane, tier or lane) of visible indicator counts.
export function countProportionalSlots(
  visibleByPaneTierOrLane: number[][][],
): number {
  let total = 0;
  for (const tiersOrLanes of visibleByPaneTierOrLane) {
    for (const tierOrLane of tiersOrLanes) {
      total += tierOrLane.length;
    }
  }
  return total;
}

export type ChartComponentSizes = {
  customFigureStyle: CustomFigureStyle;
  mergedStyle: MergedChartStyleBase;
  nLanes: number;
  nTiers: number;
  nPanes: number;
  minSubChartWidth: number;
  minSubChartHeight: number;
  xAxesHeight: number;
  paneHeaderHeight: number;
  minYAxesWidth: number;
  surroundsMinWidth: SurroundsMinWidth;
  subChartOuterInsets: SubChartOuterInsets;
  resolvedLegendLabels: LegendInput | undefined;
  legendSeries?: LegendSeries;
  // The sides of each pane's sub-charts an axis line stands against
  // (`paneAxisSides`), which decide the stroke reserves and what the category
  // axis keeps at its ends.
  axisSides: AxisSides;
  // A chart with a category axis: whether it is a text or a period axis,
  // where its ticks stand, and whether it runs along each pane's width or its
  // height.
  categoryAxis?: Pick<CategoryAxisMarking, "axisType" | "tickPosition"> & {
    along: "width" | "height";
  };
  // Proportional tier-or-lane layout only: the per-slot minimum along the
  // categorical direction (per-column width floor on OV). Set by the
  // renderers' get_size_info when proportional layout is active.
  minSlotExtent?: number;
};

// What a chart's category axis draws to mark its slots in each pane.
export function categoryAxisMarkingOf(
  info: ChartComponentSizes,
): CategoryAxisMarking {
  if (info.categoryAxis === undefined) {
    throw new Error("A chart with no category axis marks no slots");
  }
  return categoryAxisMarking(
    info.categoryAxis,
    info.mergedStyle.grid,
    info.axisSides,
  );
}

// Each renderer supplies this: turn the figure's content + a probe's layout
// geometry into the natural per-sub-chart height (the raw target before
// the legibility-floor clamp). Value-axis charts (ChartOV, Timeseries,
// Scatter) share resolveValueAxisSubChartHeight below; ChartOH, Map and Pie
// provide their own from the probe's geometry. paneGrid is the grid the
// caller resolved for this scale and width.
export type ResolveTargetExtent = (
  info: ChartComponentSizes,
  probeLayouts: PaneLayout[],
  paneGrid: PaneGrid,
) => number;

// Per-renderer legibility-FLOOR sub-chart height: the minimum per-sub-chart height
// at which the renderer's content draws WITHOUT OVERLAP (text wrapped at the
// real wrap width; rotation/caps applied). Same shape as ResolveTargetExtent but
// a different policy — the floor omits comfort terms (e.g. ideal bar thickness)
// that the natural target reserves. ChartOH supplies its wrapped-label floor;
// a chart that supplies none floors at minSubChartHeight.
export type ResolveFloorExtent = (
  info: ChartComponentSizes,
  probeLayouts: PaneLayout[],
  paneGrid: PaneGrid,
) => number;

// What a chart sizes itself by: its layout-only measure of its panes in the
// rect the surrounds leave in a figure of the width and height probed, and the
// resolvers that read a probe's layouts. The renderer builds one and passes it
// to both measureChartWithAutofit and getChartSizeConstraintsByMeasure, which
// read every height through probeChartSizes, so the floor the fit decision
// checks is the minH the page reads.
export type ChartProbeSizing = {
  probeMeasure: (
    bodyRcd: RectCoordsDims,
    paneGrid: PaneGrid,
    scale: number,
    contentStyleMemo: ContentStyleMemo,
  ) => PaneLayout[];
  resolveTarget: ResolveTargetExtent;
  resolveFloor?: ResolveFloorExtent;
  // Per-SLOT thickness resolvers (proportional panes contract fork): used
  // instead of resolveTarget and resolveFloor when the probe layouts show
  // cross-pane proportional sizing engaged along the HEIGHT direction. Same
  // shape, different semantics: the ragged decomposition is inverted per
  // slot, not per sub-chart.
  resolveTargetSlotExtent?: ResolveTargetExtent;
  resolveFloorSlotExtent?: ResolveFloorExtent;
  slotMembers?: SlotMembers;
};

// The axis along which the chart's category axis lays each sub-chart's slots
// end to end, which its floor's "figure" cause there counts as its members,
// and the extent the floor gives a slot: along the width the one its
// sub-chart width holds, along the height the renderer's `floorSlotExtent`.
export type SlotMembers =
  | { along: "width" }
  | { along: "height"; floorSlotExtent: ResolveFloorExtent };

// Natural sub-chart-height resolver for value-axis charts (ChartOV,
// Timeseries, Scatter): the idealHeight.idealSubChartHeight policy evaluated
// at the vertically-stacked sub-chart-row count (nPaneRows × nTiers).
// Layout-independent — probeLayouts is unused. The three renderers pass this
// as their ResolveTargetExtent.
export function resolveValueAxisSubChartHeight(
  info: ChartComponentSizes,
  _probeLayouts: PaneLayout[],
  paneGrid: PaneGrid,
): number {
  return info.mergedStyle.idealHeight.idealSubChartHeight(
    paneGrid.nRows * info.nTiers,
  );
}

// Single clamp + finite guard for any ResolveTargetExtent result. Keeps the
// getIdealHeight and fitReport paths from drifting and turns a NaN/Infinity
// from a custom idealHeight function into a diagnosable error rather than an
// undiagnosable crash deep in axis tick math. No sub-chart is lower than the
// floor's, nor than its value clearance needs at the probe's layout.
function finalizeTargetSubChartHeight(
  minSubChartHeight: number,
  probeLayouts: PaneLayout[],
  raw: number,
): number {
  if (!Number.isFinite(raw)) {
    throw new Error(
      `idealHeight function resolved to a non-finite sub-chart height: ${raw}`,
    );
  }
  return Math.max(
    minSubChartHeight,
    ...probeLayouts.map((l) => l.minValueClearanceSubChartHeight),
    raw,
  );
}

// The least sub-chart extent along the category axis at which each pane holds
// its tiers' or lanes' slots at `slotExtent`, their stroke reserves and the
// category clearances what they draw needs there: the pane's total over
// `nTiersOrLanes`, which the sizing's equal split (× nTiersOrLanes) recovers.
export function categoryAxisSubChartExtentAt(
  probeLayouts: PaneLayout[],
  slotExtent: number,
  nTiersOrLanes: number,
): number {
  return Math.max(
    0,
    ...probeLayouts.flatMap((l) =>
      l.categoryAxis === undefined ? [] : [
        categoryAxisExtentHolding(l.categoryAxis.tiersOrLanes, slotExtent) /
        Math.max(1, nTiersOrLanes),
      ]
    ),
  );
}

type SlotsAlong = { layouts: PaneLayout[]; nSlots: number };

// The panes whose category axis runs along `along`, and the most slots one of
// their tiers or lanes holds.
function slotsAlong(
  probeLayouts: PaneLayout[],
  along: "width" | "height",
): SlotsAlong | undefined {
  const layouts = probeLayouts.filter((l) => l.categoryAxis?.along === along);
  const tiersOrLanes = layouts.flatMap((l) =>
    l.categoryAxis?.tiersOrLanes ?? []
  );
  return tiersOrLanes.length === 0 ? undefined : {
    layouts,
    nSlots: Math.max(...tiersOrLanes.map((slots) => slots.nSlots)),
  };
}

// The floor's lanes along its width or tiers along its height, by layout
// alone: as many as the chart has, each of the fullest one's slots.
function floorTiersOrLanes(
  info: ChartComponentSizes,
  slots: SlotsAlong,
  nTiersOrLanes: number,
) {
  return tierOrLaneSlots(
    categoryAxisMarkingOf(info),
    Array(nTiersOrLanes).fill(slots.nSlots),
  );
}

// The floor's slot extent along the width: its per-slot extent under lanes
// laid out by their own slot counts, else the slot extent at which the sample
// floor's sub-charts hold the fullest lane's slots in every lane.
function floorSlotExtentAlongWidth(
  info: ChartComponentSizes,
  slots: SlotsAlong,
): number {
  return info.minSlotExtent ??
    slotExtentHolding(
      floorTiersOrLanes(info, slots, info.nLanes),
      info.minSubChartWidth * info.nLanes,
    );
}

// Two neighbouring members along an axis stand a stroke reserve apart in
// every sub-chart the axis runs through.
function strokeBetweenMembers(
  info: ChartComponentSizes,
  nAlong: number,
): number {
  return nAlong *
    strokeReservesOf(categoryAxisMarkingOf(info), {
      start: false,
      end: false,
    }).between;
}

// The floor's sub-chart width: the sample floor's, and no less than its value
// clearance needs at the probe's layout, nor, where its category axis runs
// along its width, than its slots at the floor's slot extent and the category
// clearance its axis and its content need there.
function floorSubChartWidth(
  info: ChartComponentSizes,
  probeLayouts: PaneLayout[],
): number {
  const slots = slotsAlong(probeLayouts, "width");
  return Math.max(
    info.minSubChartWidth,
    ...probeLayouts.map((l) => l.minValueClearanceSubChartWidth),
    slots === undefined ? 0 : categoryAxisSubChartExtentAt(
      slots.layouts,
      floorSlotExtentAlongWidth(info, slots),
      info.nLanes,
    ),
  );
}

// Finite guard for a per-slot target thickness (proportional panes path).
function finalizeSlotExtent(raw: number): number {
  if (!Number.isFinite(raw)) {
    throw new Error(
      `idealHeight function resolved to a non-finite slot thickness: ${raw}`,
    );
  }
  return Math.max(0, raw);
}

// Cross-pane proportional pane sizing: the direction (if any) that measureChart's
// pass 2 stamped on every probe layout. undefined = not engaged (uniform
// pane extents — the shipped decompositions apply).
function proportionalPanesDirectionOf(
  layouts: PaneLayout[],
): "width" | "height" | undefined {
  const axis = layouts[0]?.proportionalPanesDirection;
  return axis !== undefined &&
      layouts.every((l) => l.proportionalPanesDirection === axis)
    ? axis
    : undefined;
}

// The column count the chart's minimum width is built from. Under "auto"
// it is one: the smallest width the chart can take is a single stacked
// column, and only when that cannot fit does width force the type to
// shrink. An explicit count is a hard requirement and stays.
function minWidthColumns(info: ChartComponentSizes): number {
  const nCols = info.mergedStyle.panes.nCols;
  return nCols === "auto" ? 1 : nCols;
}

function chartBodyMinWidthAt(
  info: ChartComponentSizes,
  yAxesWidth: number,
  minSubChartWidth: number,
): number {
  const nPaneCols = minWidthColumns(info);
  return calculateColumnMinWidth(info, yAxesWidth, minSubChartWidth) *
      nPaneCols +
    (nPaneCols - 1) * info.mergedStyle.panes.gapX;
}

function chartMinWidthAt(
  info: ChartComponentSizes,
  yAxesWidth: number,
  minSubChartWidth: number,
): number {
  return minWidthWithSurrounds(
    chartBodyMinWidthAt(info, yAxesWidth, minSubChartWidth),
    info.surroundsMinWidth,
  );
}

// A floor's slots laid end to end along an axis, one member a slot in every
// sub-chart along it at the floor's slot extent, a stroke reserve between two
// neighbours in each, and beside them all else the floor's `extent` holds.
function slotMembers(
  info: ChartComponentSizes,
  slots: SlotsAlong,
  slotExtent: number,
  nAlong: number,
  extent: number,
  atLeast: number,
): MembersAlongAxis {
  const between = strokeBetweenMembers(info, nAlong);
  return {
    extents: Array(slots.nSlots).fill(nAlong * slotExtent),
    between,
    beside: extent - slots.nSlots * nAlong * slotExtent -
      Math.max(0, slots.nSlots - 1) * between,
    atLeast,
  };
}

// The floor's slots along its width as its minimum width holds them: where
// what the axis draws and the slots alone set each sub-chart's width, which a
// category clearance does not, and the body sets the minimum width, which a
// bottom legend or a title's word does not.
function slotMembersAlongWidth(
  info: ChartComponentSizes,
  layouts: PaneLayout[],
): MembersAlongAxis | undefined {
  const slots = slotsAlong(layouts, "width");
  if (slots === undefined) {
    return undefined;
  }
  const slotExtent = floorSlotExtentAlongWidth(info, slots);
  const subChartWidth = floorSubChartWidth(info, layouts);
  const body = chartBodyMinWidthAt(
    info,
    Math.max(...layouts.map((l) => l.yAxesWidth)),
    subChartWidth,
  ) + info.surroundsMinWidth.besideBody;
  const atLeast = Math.max(
    info.surroundsMinWidth.bottomLegend,
    info.surroundsMinWidth.figureTexts,
  );
  if (
    isOverflow(
      subChartWidth,
      categoryAxisExtentHolding(
        floorTiersOrLanes(info, slots, info.nLanes),
        slotExtent,
      ) / Math.max(1, info.nLanes),
    ) || body < atLeast
  ) {
    return undefined;
  }
  return slotMembers(
    info,
    slots,
    slotExtent,
    minWidthColumns(info) * info.nLanes,
    body,
    atLeast,
  );
}

// The floor's slots along its height as its height holds them: where what the
// axis draws and the slots alone set each sub-chart's height, which a
// category clearance does not. `height` is the floor's, which the probe's
// layouts are measured at.
function slotMembersAlongHeight(
  info: ChartComponentSizes,
  layouts: PaneLayout[],
  paneGrid: PaneGrid,
  height: number,
  floorSlotExtent: ResolveFloorExtent,
  resolveFloor: ResolveFloorExtent,
): MembersAlongAxis | undefined {
  const slots = slotsAlong(layouts, "height");
  if (slots === undefined) {
    return undefined;
  }
  const slotExtent = floorSlotExtent(info, layouts, paneGrid);
  const subChartHeight = finalizeTargetSubChartHeight(
    info.minSubChartHeight,
    layouts,
    resolveFloor(info, layouts, paneGrid),
  );
  if (
    isOverflow(
      subChartHeight,
      categoryAxisExtentHolding(
        floorTiersOrLanes(info, slots, info.nTiers),
        slotExtent,
      ) / Math.max(1, info.nTiers),
    )
  ) {
    return undefined;
  }
  return slotMembers(
    info,
    slots,
    slotExtent,
    paneGrid.nRows * info.nTiers,
    height,
    0,
  );
}

export function calculateChartIdealHeight(
  rc: RenderContext,
  width: number,
  info: ChartComponentSizes,
  inputs: FigureInputsBase,
  paneGrid: PaneGrid,
): number {
  const { nRows: nPaneRows } = paneGrid;

  const totalSubChartsHeight = info.minSubChartHeight * info.nTiers * nPaneRows;
  const tierGapsHeight = (info.nTiers - 1) * info.mergedStyle.tiers.gapY *
    nPaneRows;
  const paneGapsHeight = (nPaneRows - 1) * info.mergedStyle.panes.gapY;
  const subChartInsetsHeight =
    (info.subChartOuterInsets.top + info.subChartOuterInsets.bottom) *
    nPaneRows;

  let paneHeadersHeight = 0;
  if (!info.mergedStyle.panes.hideHeaders && info.nPanes > 1) {
    paneHeadersHeight =
      (info.paneHeaderHeight + info.mergedStyle.panes.headerGap) * nPaneRows;
  }

  const xAxesHeight = info.xAxesHeight * nPaneRows;

  return (
    totalSubChartsHeight +
    tierGapsHeight +
    paneGapsHeight +
    subChartInsetsHeight +
    paneHeadersHeight +
    xAxesHeight +
    measureChartSurrounds(rc, width, PROBE_HEIGHT, inputs, info)
      .extraHeightDueToSurrounds
  );
}

// `measureFigure` over the chart's `FigureBody`: the sizes its probes give, the
// legend its component sizes hold, and its body laid out with the pane grid and
// the content styles its probes at the same scale used.
export function measureChartWithAutofit<TInputs extends FigureInputsBase>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TInputs,
  scale: number,
  getChartComponentSizes: (fitScale: number) => ChartComponentSizes,
  layoutBody: (
    bodyRcd: RectCoordsDims,
    paneGrid: PaneGrid,
    fitScale: number,
    contentStyleMemo: ContentStyleMemo,
  ) => Pick<
    MeasuredChartLayout,
    "primitives" | "overflowCauses"
  >,
  // The probe sizing the chart's getIdealHeight passes to
  // getChartSizeConstraintsByMeasure.
  probeSizing: ChartProbeSizing,
): MeasuredFigureBase<TInputs> {
  const getSizes = memoizeByScale(getChartComponentSizes);
  const getContentStyleMemo = memoizeByScale(createContentStyleMemo);
  const probedAt = (width: number) =>
    probeChartSizes(
      rc,
      width,
      inputs,
      getSizes,
      getContentStyleMemo,
      probeSizing,
    );

  // The autofit decision checks the LEGIBILITY FLOOR (minH semantics), not the
  // natural idealH: a figure may be smaller than natural without shrinking
  // fonts.
  const probed = probedAt(bounds.w());
  const { customFigureStyle, resolvedLegendLabels } = getSizes(1.0);

  return measureFigure(rc, bounds, inputs, scale, {
    baseFontSize: customFigureStyle.baseFontSize,
    sizeAtScale: probed.floorAt,
    sizeInWidth: (fitScale, width) => {
      const probedInWidth = width === bounds.w() ? probed : probedAt(width);
      return {
        ...probedInWidth.floorAt(fitScale),
        membersAlong: probedInWidth.floorMembersAt(fitScale),
      };
    },
    naturalH: probed.naturalHeight(),
    legend: resolvedLegendLabels,
    legendSeries: (fitScale) => getSizes(fitScale).legendSeries,
    layout: (fitScale, bodyRcd) => {
      const { primitives, overflowCauses } = layoutBody(
        bodyRcd,
        probed.gridAt(fitScale),
        fitScale,
        getContentStyleMemo(fitScale),
      );
      return { elements: primitives, overflowCauses };
    },
  });
}

// The surrounds of a chart in a figure of a width and a height, at the scale of
// its component sizes.
function measureChartSurrounds(
  rc: RenderContext,
  width: number,
  height: number,
  inputs: FigureInputsBase,
  info: ChartComponentSizes,
): MeasuredSurrounds {
  return measureSurrounds(
    rc,
    new RectCoordsDims([0, 0, width, height]),
    info.customFigureStyle,
    inputs.title,
    inputs.subtitle,
    inputs.footnote,
    info.resolvedLegendLabels,
    info.legendSeries,
  );
}

// The pane grid at each scale of one frame width. Under "auto" its columns
// hold each pane's sub-charts as wide as their value clearance needs, which a
// probe of the panes one to a row gives, as the chart's minimum width holds
// them, so no column it packs clamps a clearance in a figure that fits.
function paneGridsByScale(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  getSizes: (scale: number) => ChartComponentSizes,
  probePanes: (
    scale: number,
    paneGrid: PaneGrid,
    height: number,
  ) => PaneLayout[],
): (scale: number) => PaneGrid {
  return memoizeByScale((scale: number) => {
    const info = getSizes(scale);
    if (info.mergedStyle.panes.nCols !== "auto" || info.nPanes < 2) {
      return resolvePaneGrid(info, width);
    }
    const oneColumn: PaneGrid = { nCols: 1, nRows: info.nPanes };
    const layouts = probePanes(
      scale,
      oneColumn,
      calculateChartIdealHeight(rc, width, info, inputs, oneColumn),
    );
    return resolvePaneGrid(info, width, floorSubChartWidth(info, layouts));
  });
}

// A chart's pane grid and heights at one frame width, the heights inverted
// through real probes, each probe memoized by its scale and height: the floor
// at a scale (the minimum width and the height at which the most constrained
// sub-chart holds the floor resolver's extent), the slots the floor lays end
// to end along the axis its probe sizing names, as the members of its cause
// there, and the natural height (at scale 1, the natural target's). Under
// tiers, lanes or panes laid out by their own slot counts the sub-charts hold
// no one count of slots, so the floor names no members.
function probeChartSizes(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  getSizes: (scale: number) => ChartComponentSizes,
  getContentStyleMemo: (scale: number) => ContentStyleMemo,
  probeSizing: ChartProbeSizing,
): {
  gridAt: (scale: number) => PaneGrid;
  floorAt: (scale: number) => { minWidth: number; idealHeight: number };
  floorMembersAt: (
    scale: number,
  ) => Partial<Record<"height" | "width", MembersAlongAxis>>;
  naturalHeight: () => number;
} {
  const probePanes = (scale: number, paneGrid: PaneGrid, height: number) =>
    probeSizing.probeMeasure(
      measureChartSurrounds(rc, width, height, inputs, getSizes(scale)).bodyRcd,
      paneGrid,
      scale,
      getContentStyleMemo(scale),
    );
  const getGrid = paneGridsByScale(rc, width, inputs, getSizes, probePanes);
  const probeAt = memoizeByScale((scale: number) =>
    memoizeByScale((probeH: number) =>
      probePanes(scale, getGrid(scale), probeH)
    )
  );
  const invertAt = (
    scale: number,
    resolveSubChartExtent: ResolveTargetExtent,
    resolveSlotExtent: ResolveTargetExtent | undefined,
  ) => {
    const info = getSizes(scale);
    const paneGrid = getGrid(scale);
    const probe = probeAt(scale);
    const est = calculateChartIdealHeight(rc, width, info, inputs, paneGrid);
    const layouts = probe(est);
    return proportionalPanesDirectionOf(layouts) === "height" &&
        resolveSlotExtent
      ? computeChartIdealHeightProportionalPanes(
        finalizeSlotExtent(resolveSlotExtent(info, layouts, paneGrid)),
        probe,
        est,
      )
      : computeChartIdealHeightByMeasure(
        paneGrid.nRows,
        info.nTiers,
        (probeLayouts) =>
          finalizeTargetSubChartHeight(
            info.minSubChartHeight,
            probeLayouts,
            resolveSubChartExtent(info, probeLayouts, paneGrid),
          ),
        probe,
        est,
      );
  };
  const resolveFloor: ResolveFloorExtent = probeSizing.resolveFloor ??
    ((info) => info.minSubChartHeight);
  const floorAt = memoizeByScale((scale: number) => {
    const height = invertAt(
      scale,
      resolveFloor,
      probeSizing.resolveFloorSlotExtent,
    );
    return {
      minWidth: chartMinWidthFromLayouts(
        getSizes(scale),
        probeAt(scale)(height),
      ),
      idealHeight: height,
    };
  });
  return {
    gridAt: getGrid,
    floorAt,
    floorMembersAt: memoizeByScale(
      (
        scale: number,
      ): Partial<Record<"height" | "width", MembersAlongAxis>> => {
        const slotMembers = probeSizing.slotMembers;
        if (slotMembers === undefined) {
          return {};
        }
        const floorHeight = floorAt(scale).idealHeight;
        const layouts = probeAt(scale)(floorHeight);
        if (layouts.some((l) => l.nProportionalTiersOrLanes !== undefined)) {
          return {};
        }
        const info = getSizes(scale);
        if (slotMembers.along === "width") {
          const width = slotMembersAlongWidth(info, layouts);
          return width === undefined ? {} : { width };
        }
        const height = slotMembersAlongHeight(
          info,
          layouts,
          getGrid(scale),
          floorHeight,
          slotMembers.floorSlotExtent,
          resolveFloor,
        );
        return height === undefined ? {} : { height };
      },
    ),
    naturalHeight: () =>
      invertAt(
        1.0,
        probeSizing.resolveTarget,
        probeSizing.resolveTargetSlotExtent,
      ),
  };
}

// The chart's minimum width with the probe's real y axes' widths in place of
// the estimate and its sub-charts as wide as their value clearance needs;
// proportional OV pane widths sum per-pane totals instead of max × count.
function chartMinWidthFromLayouts(
  info: ChartComponentSizes,
  layouts: PaneLayout[],
): number {
  return proportionalPanesDirectionOf(layouts) === "width"
    ? calculateChartMinWidthProportionalPanes(info, layouts)
    : chartMinWidthAt(
      info,
      Math.max(...layouts.map((l) => l.yAxesWidth)),
      floorSubChartWidth(info, layouts),
    );
}

// ---------------------------------------------------------------------------
// Phase A: measure-once-then-decompose
// ---------------------------------------------------------------------------

// Inverts H = overhead(width) + nPaneRows×nTiers×uniformSubChartHeight to find the total
// figure height at which the minimum sub-chart height equals the target the
// probe's layouts give.
//
// The fixed-point iteration handles the one circularity: the Y-axis tick-count
// guess depends on uniformSubChartHeight, which affects overhead (x-label wrap,
// lane headers) and the value clearance the target holds. Up to MAX_ITER
// probes; converges in ≤2 for typical figures.
//
// probeMeasure(probeH) runs the real measure at the given height and returns
// the per-pane layouts. Pass a memoized closure — probes are cheap when
// re-called at already-computed heights.
function computeChartIdealHeightByMeasure(
  nPaneRows: number,
  nTiers: number,
  targetSubChartHeightAt: (probeLayouts: PaneLayout[]) => number,
  probeMeasure: (probeH: number) => PaneLayout[],
  initialProbeH: number,
): number {
  const MAX_ITER = 3;
  let currentH = Math.max(50, initialProbeH);
  for (let i = 0; i < MAX_ITER; i++) {
    const layouts = probeMeasure(currentH);
    const targetSubChartHeight = targetSubChartHeightAt(layouts);
    // Use the globally minimum uniformSubChartHeight (most-constrained pane).
    // Clamp to 0: when the probe is below overhead (e.g. at the estimate
    // for a figure with tall vertical x-labels), uniformSubChartHeight can be
    // negative — treat it as 0 so the overhead is recovered and the iteration
    // converges to overhead + nPaneRows×nTiers×targetSubChartHeight.
    const minSubChart = Math.max(
      0,
      Math.min(...layouts.map((l) => l.uniformSubChartHeight)),
    );
    const overhead = currentH - nPaneRows * nTiers * minSubChart;
    const nextH = overhead + nPaneRows * nTiers * targetSubChartHeight;
    if (Math.abs(nextH - currentH) < 0.5) {
      currentH = nextH;
      break;
    }
    currentH = nextH;
  }
  return currentH;
}

// A chart's size constraints, inverted through real
// probes with the probe sizing its measure passes to measureChartWithAutofit:
// idealH is the natural height, minH the floor the fit decision checks, at the
// floor scale, minW the floor's settled minimum width, and minComfortableWidth
// the settled minimum width of the floor at scale 1.
export function getChartSizeConstraintsByMeasure<
  TInputs extends FigureInputsBase,
>(
  rc: RenderContext,
  width: number,
  inputs: TInputs,
  getChartComponentSizes: (scale: number) => ChartComponentSizes,
  probeSizing: ChartProbeSizing,
): SizeConstraints {
  const getSizes = memoizeByScale(getChartComponentSizes);
  const getContentStyleMemo = memoizeByScale(createContentStyleMemo);
  const probedAt = (w: number) =>
    probeChartSizes(
      rc,
      w,
      inputs,
      getSizes,
      getContentStyleMemo,
      probeSizing,
    );
  const probed = probedAt(width);
  const idealH = probed.naturalHeight();
  const settledMinWidthAt = memoizeByScale((scale: number) =>
    settleMinWidth(
      width,
      (w) => (w === width ? probed : probedAt(w)).floorAt(scale).minWidth,
    )
  );

  const minComfortableWidth = settledMinWidthAt(1.0);
  const neededScalingToFitWidth = width >= minComfortableWidth
    ? 1.0
    : width / minComfortableWidth;

  // maxH = idealH signals "I resist stretching past ideal"; the page layouter
  // owns how far it may actually stretch (content.figureMaxStretch). Stretch is
  // a layout concern, not a figure property.
  const maxH = idealH;

  const floorScale = resolveFigureFloorScale(
    inputs.autofit,
    getSizes(1.0).customFigureStyle.baseFontSize,
  );

  return {
    minH: probed.floorAt(floorScale).idealHeight,
    idealH,
    maxH,
    minW: settledMinWidthAt(floorScale),
    neededScalingToFitWidth,
    minComfortableWidth,
  };
}

// Proportional panes, OH (free = HEIGHT): inverts
//   H = overhead + Σ_p (slotExtent × nInd_p + stroke reserves_p
//       + category clearances_p at slotExtent)
// where overhead = H_probe − Σ_p freeCategoryAxisExtent_p is recovered from a real
// probe (the sum of per-pane overheads, pane gaps, and surrounds). Same
// fixed-point shape as computeChartIdealHeightByMeasure with the true ragged
// coefficient instead of the uniform nPaneRows×nTiers product — the uniform
// inversion is wrong once pane extents vary with their slot totals.
function computeChartIdealHeightProportionalPanes(
  targetSlotExtent: number,
  probeMeasure: (probeH: number) => PaneLayout[],
  initialProbeH: number,
): number {
  const MAX_ITER = 3;
  let currentH = Math.max(50, initialProbeH);
  for (let i = 0; i < MAX_ITER; i++) {
    const layouts = probeMeasure(currentH);
    let freeTotal = 0;
    let categoryAxesTotal = 0;
    for (const l of layouts) {
      const nTiersOrLanes = l.nProportionalTiersOrLanes ?? 0;
      // Clamp to 0 like the uniform path: below-overhead probes report
      // negative free extents; treat as 0 so overhead is recovered.
      freeTotal += Math.max(0, l.uniformSubChartHeight * nTiersOrLanes);
      categoryAxesTotal += categoryAxisExtentHolding(
        l.categoryAxis?.tiersOrLanes ?? [],
        targetSlotExtent,
      );
    }
    const overhead = currentH - freeTotal;
    const nextH = overhead + categoryAxesTotal;
    if (Math.abs(nextH - currentH) < 0.5) {
      currentH = nextH;
      break;
    }
    currentH = nextH;
  }
  return currentH;
}

// Proportional panes, OV (free = WIDTH): a pane row's width is the SUM over
// its panes of (slot total × per-slot width + stroke reserves + the category
// clearances at that per-slot width + lane gaps + the
// sub-charts' outer insets + that pane's own probed y axes' width), not
// max × count. Mirrors chartMinWidthAt's terms (pane padding is likewise not
// modeled).
function calculateChartMinWidthProportionalPanes(
  info: ChartComponentSizes,
  layouts: PaneLayout[],
): number {
  const minSlotExtent = info.minSlotExtent ?? 0;
  const { left, right } = info.subChartOuterInsets;
  let total = 0;
  for (const l of layouts) {
    const nTiersOrLanes = l.nProportionalTiersOrLanes ?? 0;
    total += categoryAxisExtentHolding(
      l.categoryAxis?.tiersOrLanes ?? [],
      minSlotExtent,
    ) +
      Math.max(0, nTiersOrLanes - 1) * info.mergedStyle.lanes.gapX +
      left + right +
      l.yAxesWidth;
  }
  const paneGapsWidth = (layouts.length - 1) * info.mergedStyle.panes.gapX;
  return minWidthWithSurrounds(
    total + paneGapsWidth,
    info.surroundsMinWidth,
  );
}
