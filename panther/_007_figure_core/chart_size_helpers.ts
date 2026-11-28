// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type CustomFigureStyle,
  type FigureFitReport,
  type MergedChartStyleBase,
  RectCoordsDims,
  type RenderContext,
  type SizeConstraints,
} from "./deps.ts";
import type { FigureInputsBase } from "./types.ts";
import type { LegendInput } from "./_legend/scale_legend_types.ts";
import type { LegendSeries } from "./_legend/types.ts";
import type { PaneLayout } from "./measure_types.ts";
import {
  categoryAxisExtent,
  categoryAxisExtentHolding,
  categoryClearanceAt,
  categoryClearancesAt,
  computeSlotExtent,
  computeTotalGridLineStrokeWidth,
} from "./_axes/slot_layout.ts";
import {
  type ContentStyleMemo,
  createContentStyleMemo,
} from "./_content/content_style_memo.ts";
import {
  buildFitReport,
  findFitScaleWithFloor,
  memoizeByScale,
  resolveFigureAutofitOptions,
  resolveFigureFloorScale,
} from "./autofit.ts";
import {
  measureSurrounds,
  minWidthWithSurrounds,
  type SurroundsMinWidth,
} from "./_surrounds/measure_surrounds.ts";
import {
  calculateColumnMinWidth,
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

// Proportional tier-or-lane layout: the fullest pane's category-axis extent —
// Σ over its tiers or lanes of (visible slots × slotExtent) plus the inter-slot strokes
// in sides mode (Σ_b (n_b + 1) = nSlots + nTiersOrLanes). Tiers or lanes with no visible
// indicators are dropped (empty tier-or-lane policy). Callers divide by their
// reported tier-or-lane count so the uniform decomposition (× nTiersOrLanes) recovers the
// pane total.
export function maxProportionalPaneCategoryAxisExtent(
  visibleByPaneTierOrLane: number[][][],
  slotExtent: number,
  centered: boolean,
  gridLineStrokeWidth: number,
): number {
  let max = 0;
  for (const tiersOrLanes of visibleByPaneTierOrLane) {
    const counts = tiersOrLanes.filter((b) => b.length > 0).map((b) =>
      b.length
    );
    const nSlots = counts.reduce((a, b) => a + b, 0);
    const strokes = computeTotalGridLineStrokeWidth(
      nSlots,
      counts.length,
      centered,
      gridLineStrokeWidth,
    );
    max = Math.max(max, nSlots * slotExtent + strokes);
  }
  return max;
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
  // Proportional tier-or-lane layout only: the per-slot minimum along the
  // categorical direction (per-column width floor on OV) and the text-axis
  // tick mode (drives the inter-slot stroke term). Set by the renderers'
  // get_size_info when proportional layout is active.
  minSlotExtent?: number;
  slotTicksCentered?: boolean;
};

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

// What a chart sizes itself by: its layout-only measure,
// which probes a height, and the resolvers that read a probe's layouts. The
// renderer builds one per width and passes it to both measureChartWithAutofit
// and getChartSizeConstraintsByMeasure, which read every height through
// probeChartSizes, so the floor the fit decision checks is the minH the page
// reads.
export type ChartProbeSizing = {
  probeMeasure: (
    probeH: number,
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
};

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

// The least sub-chart extent along the category axis at which each pane whose
// labels reach past an end of its slots at `slotExtent` holds its slots at
// that extent and the category clearance its labels need there: its tiers'
// or lanes' extent, or, under tiers or lanes laid out by their own slot
// counts, the pane's total over `nTiersOrLanes`, as
// maxProportionalPaneCategoryAxisExtent gives it. A pane whose labels reach
// past no end needs its slots alone, which the caller's own term holds.
export function categoryAxisSubChartExtentAt(
  probeLayouts: PaneLayout[],
  slotExtent: number,
  nTiersOrLanes: number,
  gridLineStrokeWidth: number,
): number {
  return Math.max(
    0,
    ...probeLayouts.flatMap((l) => {
      const axis = l.categoryAxis;
      if (axis === undefined) {
        return [];
      }
      const { start, end } = categoryClearanceAt(
        axis.tiersOrLanes,
        slotExtent,
        axis.centered,
        gridLineStrokeWidth,
      );
      if (start + end <= 0) {
        return [];
      }
      return l.nProportionalTiersOrLanes === undefined
        ? axis.tiersOrLanes.map(({ nSlots }) =>
          categoryAxisExtent(
            nSlots,
            slotExtent,
            axis.centered,
            gridLineStrokeWidth,
          ) + start + end
        )
        : [
          categoryAxisExtentHolding(axis, slotExtent, gridLineStrokeWidth) /
          Math.max(1, nTiersOrLanes),
        ];
    }),
  );
}

// The floor's sub-chart width: the sample floor's, and no less than its value
// clearance needs at the probe's layout, nor, where its category axis runs
// along its width, than its slots at the floor's slot extent and the category
// clearance its labels need there: the floor's per-slot extent under lanes
// laid out by their own slot counts, else the slot extent the sample floor
// gives its fullest lane.
function floorSubChartWidth(
  info: ChartComponentSizes,
  probeLayouts: PaneLayout[],
): number {
  const gsw = info.mergedStyle.grid.gridLineStrokeWidth;
  const alongWidth = probeLayouts.filter((l) =>
    l.categoryAxis?.along === "width"
  );
  const slotsAlongWidth = alongWidth.flatMap((l) =>
    l.categoryAxis?.tiersOrLanes ?? []
  );
  const floorSlotExtent = () =>
    info.minSlotExtent ??
      computeSlotExtent(
        info.minSubChartWidth,
        Math.max(...slotsAlongWidth.map((slots) => slots.nSlots)),
        alongWidth[0].categoryAxis?.centered ?? false,
        gsw,
      );
  return Math.max(
    info.minSubChartWidth,
    ...probeLayouts.map((l) => l.minValueClearanceSubChartWidth),
    slotsAlongWidth.length === 0 ? 0 : categoryAxisSubChartExtentAt(
      alongWidth,
      floorSlotExtent(),
      info.nLanes,
      gsw,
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

function chartMinWidthAt(
  info: ChartComponentSizes,
  yAxesWidth: number,
  minSubChartWidth: number,
): number {
  const nPaneCols = minWidthColumns(info);
  return minWidthWithSurrounds(
    calculateColumnMinWidth(info, yAxesWidth, minSubChartWidth) * nPaneCols +
      (nPaneCols - 1) * info.mergedStyle.panes.gapX,
    info.surroundsMinWidth,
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

  const dummyBounds = new RectCoordsDims({
    x: 0,
    y: 0,
    w: width,
    h: 9999,
  });
  const mSurrounds = measureSurrounds(
    rc,
    dummyBounds,
    info.customFigureStyle,
    inputs.title,
    inputs.subtitle,
    inputs.footnote,
    info.resolvedLegendLabels,
    info.legendSeries,
  );

  return (
    totalSubChartsHeight +
    tierGapsHeight +
    paneGapsHeight +
    subChartInsetsHeight +
    paneHeadersHeight +
    xAxesHeight +
    mSurrounds.extraHeightDueToSurrounds
  );
}

export function measureChartWithAutofit<
  TInputs extends FigureInputsBase,
  TMeasured extends { cramped?: boolean; fitReport?: FigureFitReport },
>(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TInputs,
  getChartComponentSizes: (scale: number) => ChartComponentSizes,
  measureFn: (
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
    paneGrid: PaneGrid,
    fitScale: number,
    contentStyleMemo: ContentStyleMemo,
  ) => TMeasured,
  // The probe sizing the chart's getIdealHeight passes to
  // getChartSizeConstraintsByMeasure.
  probeSizing: ChartProbeSizing,
): TMeasured {
  const autofitOpts = resolveFigureAutofitOptions(inputs.autofit);
  const getSizes = memoizeByScale(getChartComponentSizes);
  const getContentStyleMemo = memoizeByScale(createContentStyleMemo);
  const getGrid = paneGridsByScale(
    rc,
    bounds.w(),
    inputs,
    getSizes,
    getContentStyleMemo,
    probeSizing,
  );
  if (!autofitOpts) {
    // No shrink-to-fit: lay out at authored DU sizes.
    return measureFn(
      rc,
      bounds,
      inputs,
      getGrid(1.0),
      1.0,
      getContentStyleMemo(1.0),
    );
  }

  // The autofit decision checks the LEGIBILITY FLOOR (minH semantics), not the
  // natural idealH: a figure may be smaller than natural without shrinking
  // fonts.
  const probed = probeChartSizes(
    rc,
    bounds.w(),
    inputs,
    getSizes,
    getGrid,
    getContentStyleMemo,
    probeSizing,
  );

  const { fitScale, floorScale, cramped } = findFitScaleWithFloor(
    bounds.w(),
    bounds.h(),
    {
      minScale: autofitOpts.minScale,
      maxScale: autofitOpts.maxScale,
      baseFontSizeDu: getSizes(1.0).customFigureStyle.baseFontSize,
      minFontSizeDu: autofitOpts.minFontSizeDu,
    },
    probed.floorAt,
  );

  const measured = measureFn(
    rc,
    bounds,
    inputs,
    getGrid(fitScale),
    fitScale,
    getContentStyleMemo(fitScale),
  );
  // OR, never overwrite: the figure itself may have flagged starvation (a
  // label budget infeasible even at the legibility floor), and that signal
  // must survive the autofit decision. The autofit-off path above returns
  // measureFn's result untouched, so the figure's own flag survives there
  // without any code.
  const combinedCramped = cramped || measured.cramped === true;
  measured.cramped = combinedCramped;
  measured.fitReport = buildFitReport(
    fitScale,
    floorScale,
    combinedCramped,
    probed.floorAt,
    probed.naturalHeight(),
  );
  return measured;
}

// The pane grid at each scale of one frame width. Under "auto" its columns
// hold each pane's sub-charts as wide as their value clearance needs, which a
// probe of the panes one to a row gives, as the chart's minimum width holds
// them, so no column it packs clamps a clearance in a figure that is not
// cramped.
function paneGridsByScale(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  getSizes: (scale: number) => ChartComponentSizes,
  getContentStyleMemo: (scale: number) => ContentStyleMemo,
  probeSizing: ChartProbeSizing,
): (scale: number) => PaneGrid {
  return memoizeByScale((scale: number) => {
    const info = getSizes(scale);
    if (info.mergedStyle.panes.nCols !== "auto" || info.nPanes < 2) {
      return resolvePaneGrid(info, width);
    }
    const oneColumn: PaneGrid = { nCols: 1, nRows: info.nPanes };
    const layouts = probeSizing.probeMeasure(
      calculateChartIdealHeight(rc, width, info, inputs, oneColumn),
      oneColumn,
      scale,
      getContentStyleMemo(scale),
    );
    return resolvePaneGrid(info, width, floorSubChartWidth(info, layouts));
  });
}

// A chart's heights at one frame width, inverted through real probes, each
// probe memoized by its scale and height: the floor at a scale (the minimum
// width and the height at which the most constrained sub-chart holds the
// floor resolver's extent) and the natural height (at scale 1, the natural
// target's).
function probeChartSizes(
  rc: RenderContext,
  width: number,
  inputs: FigureInputsBase,
  getSizes: (scale: number) => ChartComponentSizes,
  getGrid: (scale: number) => PaneGrid,
  getContentStyleMemo: (scale: number) => ContentStyleMemo,
  probeSizing: ChartProbeSizing,
): {
  probeAt: (scale: number) => (probeH: number) => PaneLayout[];
  floorAt: (scale: number) => { minWidth: number; idealHeight: number };
  naturalHeight: () => number;
} {
  const probeAt = memoizeByScale((scale: number) =>
    memoizeByScale((probeH: number) =>
      probeSizing.probeMeasure(
        probeH,
        getGrid(scale),
        scale,
        getContentStyleMemo(scale),
      )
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
        info.mergedStyle.grid.gridLineStrokeWidth,
        info.slotTicksCentered ?? false,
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
  return {
    probeAt,
    floorAt: memoizeByScale((scale: number) => {
      const height = invertAt(
        scale,
        probeSizing.resolveFloor ?? ((info) => info.minSubChartHeight),
        probeSizing.resolveFloorSlotExtent,
      );
      return {
        minWidth: chartMinWidthFromLayouts(
          getSizes(scale),
          probeAt(scale)(height),
        ),
        idealHeight: height,
      };
    }),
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
// idealH is the natural height, and minH and minW are the floor the fit
// decision checks, at the floor scale.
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
  const probed = probeChartSizes(
    rc,
    width,
    inputs,
    getSizes,
    paneGridsByScale(
      rc,
      width,
      inputs,
      getSizes,
      getContentStyleMemo,
      probeSizing,
    ),
    getContentStyleMemo,
    probeSizing,
  );
  const idealH = probed.naturalHeight();

  const minComfortableWidth = chartMinWidthFromLayouts(
    getSizes(1.0),
    probed.probeAt(1.0)(idealH),
  );
  const neededScalingToFitWidth = width >= minComfortableWidth
    ? 1.0
    : width / minComfortableWidth;

  // maxH = idealH signals "I resist stretching past ideal"; the page layouter
  // owns how far it may actually stretch (content.figureMaxStretch). Stretch is
  // a layout concern, not a figure property.
  const maxH = idealH;

  const floor = probed.floorAt(
    resolveFigureFloorScale(
      inputs.autofit,
      getSizes(1.0).customFigureStyle.baseFontSize,
    ),
  );

  return {
    minH: floor.idealHeight,
    idealH,
    maxH,
    minW: floor.minWidth,
    neededScalingToFitWidth,
    minComfortableWidth,
  };
}

// Proportional panes, OH (free = HEIGHT): inverts
//   H = overhead + slotExtent × Σ_(pane, tier or lane) nInd + Σ_p strokes_p
//       + Σ_p category clearances_p (at slotExtent)
// where overhead = H_probe − Σ_p freeCategoryAxisExtent_p is recovered from a real
// probe (the sum of per-pane overheads, pane gaps, and surrounds). Same
// fixed-point shape as computeChartIdealHeightByMeasure with the true ragged
// coefficient instead of the uniform nPaneRows×nTiers product — the uniform
// inversion is wrong once pane extents vary with their slot totals.
function computeChartIdealHeightProportionalPanes(
  targetSlotExtent: number,
  gridLineStrokeWidth: number,
  centered: boolean,
  probeMeasure: (probeH: number) => PaneLayout[],
  initialProbeH: number,
): number {
  const MAX_ITER = 3;
  let currentH = Math.max(50, initialProbeH);
  for (let i = 0; i < MAX_ITER; i++) {
    const layouts = probeMeasure(currentH);
    let freeTotal = 0;
    let nSlots = 0;
    let strokesTotal = 0;
    let clearancesTotal = 0;
    for (const l of layouts) {
      const nTiersOrLanes = l.nProportionalTiersOrLanes ?? 0;
      const slots = l.nProportionalSlots ?? 0;
      // Clamp to 0 like the uniform path: below-overhead probes report
      // negative free extents; treat as 0 so overhead is recovered.
      freeTotal += Math.max(0, l.uniformSubChartHeight * nTiersOrLanes);
      nSlots += slots;
      strokesTotal += computeTotalGridLineStrokeWidth(
        slots,
        nTiersOrLanes,
        centered,
        gridLineStrokeWidth,
      );
      clearancesTotal += categoryClearancesAt(
        l.categoryAxis,
        targetSlotExtent,
        gridLineStrokeWidth,
      );
    }
    const overhead = currentH - freeTotal;
    const nextH = overhead + targetSlotExtent * nSlots + strokesTotal +
      clearancesTotal;
    if (Math.abs(nextH - currentH) < 0.5) {
      currentH = nextH;
      break;
    }
    currentH = nextH;
  }
  return currentH;
}

// Proportional panes, OV (free = WIDTH): a pane row's width is the SUM over
// its panes of (slot total × per-slot width + strokes + the category
// clearances at that per-slot width + lane gaps + the
// sub-charts' outer insets + that pane's own probed y axes' width), not
// max × count. Mirrors chartMinWidthAt's terms (pane padding is likewise not
// modeled).
function calculateChartMinWidthProportionalPanes(
  info: ChartComponentSizes,
  layouts: PaneLayout[],
): number {
  const minSlotExtent = info.minSlotExtent ?? 0;
  const centered = info.slotTicksCentered ?? false;
  const gsw = info.mergedStyle.grid.gridLineStrokeWidth;
  const { left, right } = info.subChartOuterInsets;
  let total = 0;
  for (const l of layouts) {
    const slots = l.nProportionalSlots ?? 0;
    const nTiersOrLanes = l.nProportionalTiersOrLanes ?? 0;
    total += slots * minSlotExtent +
      computeTotalGridLineStrokeWidth(slots, nTiersOrLanes, centered, gsw) +
      categoryClearancesAt(l.categoryAxis, minSlotExtent, gsw) +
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
