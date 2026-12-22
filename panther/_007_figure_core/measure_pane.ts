// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  measureSecondYValueAxis,
  measureYAxisLayout,
  measureYCategoryAxis,
  measureYValueAxis,
} from "./_axes/measure_y_axis.ts";
import {
  measureSecondXValueAxis,
  measureXCategoryAxis,
  measureXValueAxis,
  xCategoryAxisEndTickLabels,
} from "./_axes/measure_x_axis.ts";
import {
  type CategoryAxisReach,
  type CategoryAxisSlots,
  categoryClearanceAt,
  type FlushEnds,
  layOutTiersOrLanes,
  measureCategoryClearance,
  type PaneCategoryAxisSlots,
  tierOrLaneFlushEnds,
  tierOrLaneSlots,
} from "./_axes/slot_layout.ts";
import { yTextAxisEndTickLabels } from "./_axes/y_text/measure.ts";
import { memoized } from "./_content/content_style_memo.ts";
import type {
  ChartHeaderPrimitive,
  DataDimension,
  MeasuredText,
  MergedChartStyleBase,
  Primitive,
  RenderContext,
  TextInfoUnkeyed,
} from "./deps.ts";
import {
  buildItem,
  getDimensionMembers,
  hitIdentity,
  itemCoordinate,
  Padding,
  RectCoordsDims,
  withPaintedBounds,
  Z_INDEX,
} from "./deps.ts";
import type {
  ChartTiersOrLanes,
  MeasuredAxes,
  MeasurePaneConfig,
  PaneLayout,
  PaneTierOrLaneLayout,
  ProportionalTiersOrLanes,
} from "./measure_types.ts";
import type { ChartItemDataDimensions } from "./chart_items.ts";
import {
  calculateSubChartOuterInsets,
  categoryAxisMarking,
  paneAxisSides,
} from "./dimension_helpers.ts";
import { generatePaneContentPrimitives } from "./generate_pane_content_primitives.ts";
import {
  buildSubCharts,
  categoryAxisOf,
  categoryAxisReachesOf,
  resolvePaneContent,
  type UnplacedSubChartWithContent,
  xValueAxisReading,
  yValueAxisReading,
} from "./sub_charts.ts";

// The "-if-no-lanes" variants self-resolve at measure time (this is the only
// point where both the style choice and the data dimensions are in scope): the
// named position when this chart has no real lane disaggregation (a chart
// with tiers but no lanes gains nothing from reserving a left-hand gutter
// for tier headers), left otherwise so lane headers and tier headers don't
// compete for the same horizontal strip.
function resolveTierHeaderPosition(
  headerPosition: MergedChartStyleBase["tiers"]["headerPosition"],
  lane: DataDimension | undefined,
): "left" | "above-axis" | "above-sub-chart" {
  if (
    headerPosition !== "above-axis-if-no-lanes" &&
    headerPosition !== "above-sub-chart-if-no-lanes"
  ) {
    return headerPosition;
  }
  if (lane !== undefined) {
    return "left";
  }
  return headerPosition === "above-axis-if-no-lanes"
    ? "above-axis"
    : "above-sub-chart";
}

type ChartMasks = MeasurePaneConfig<unknown>["chart"]["masks"];

// Unbalanced tier or lane membership: the subset a pane shows, in global
// indices; otherwise every tier or lane.
function shownTiersOrLanes(
  masks: ChartMasks,
  i_pane: number,
  tierOrLaneDimension: "tier" | "lane",
  allTiersOrLanes: number[],
): number[] {
  return (tierOrLaneDimension === "tier"
    ? masks?.visibleTiersByPane
    : masks?.visibleLanesByPane)?.[i_pane] ?? allTiersOrLanes;
}

// Proportional tier-or-lane layout: the tiers or lanes a pane shows, each
// with its own visible indicators, dropping those with none in the pane
// (empty tier-or-lane policy — legitimate data, never asserted).
function proportionalTiersOrLanes(
  masks: ChartMasks,
  i_pane: number,
  tierOrLaneDimension: "tier" | "lane",
  allTiersOrLanes: number[],
): ProportionalTiersOrLanes | undefined {
  const byTierOrLane = masks?.visibleIndicatorsByPaneTierOrLane?.[i_pane];
  if (byTierOrLane === undefined) {
    return undefined;
  }
  const tierOrLaneIndices = shownTiersOrLanes(
    masks,
    i_pane,
    tierOrLaneDimension,
    allTiersOrLanes,
  ).filter((b) => (byTierOrLane[b]?.length ?? 0) > 0);
  return {
    tierOrLaneDimension,
    tierOrLaneIndices,
    visibleIndicators: tierOrLaneIndices.map((b) => byTierOrLane[b] ?? []),
  };
}

// A pane's sub-charts' content; its category axis's slots, which the floor
// and the panes' shared slot extent read; its tiers or lanes laid out along
// it, each its slots, its stroke reserves and its category clearances at the
// one slot extent they share; and the narrowest slot extent any pane draws,
// at which a text axis decides whether its labels stand past its ticks, and
// an x text axis's labels wrap to the height its axis takes, alike in every
// pane.
export type PaneCategoryAxis = {
  subCharts: UnplacedSubChartWithContent[];
  slots: PaneCategoryAxisSlots;
  layout: PaneTierOrLaneLayout;
  narrowestSlotExtent: number;
};

// Whether tier headers stand above a pane's sub-charts, between a second x
// axis and its first tier.
export function tierHeadersStandAbove(
  style: MergedChartStyleBase,
  tier: DataDimension | undefined,
  lane: DataDimension | undefined,
): boolean {
  return !style.tiers.hideHeaders && tier !== undefined &&
    tier.members.length >= 2 &&
    resolveTierHeaderPosition(style.tiers.headerPosition, lane) !== "left";
}

export function chartTiersOrLanesOf(
  chart: MeasurePaneConfig<unknown>["chart"],
): ChartTiersOrLanes {
  const { axes, masks, dataDimensions } = chart;
  if (axes.kind !== "category-and-value") {
    return {
      byPane: [],
      distinctSlotCounts: [],
      narrowestSlotExtents: new Map(),
    };
  }
  const nMembers = axes.orientation === "horizontal"
    ? axes.y.indicatorMembers.length
    : axes.x.type === "text"
    ? axes.x.indicatorMembers.length
    : axes.x.nTimePoints;
  const allMembers = Array.from({ length: nMembers }, (_, i) => i);
  const tierOrLaneDimension = axes.orientation === "horizontal"
    ? "tier"
    : "lane";
  const allTiersOrLanes = getDimensionMembers(
    tierOrLaneDimension === "tier" ? dataDimensions.tier : dataDimensions.lane,
  ).map((_, i) => i);
  // Each tier or lane shows its own indicators under proportional layout,
  // and otherwise the pane's, in its order: a subset under unbalanced
  // membership, a permutation under a value sort.
  const byPane = getDimensionMembers(dataDimensions.pane).map(
    (_, i_pane): ProportionalTiersOrLanes => {
      const proportional = proportionalTiersOrLanes(
        masks,
        i_pane,
        tierOrLaneDimension,
        allTiersOrLanes,
      );
      if (proportional !== undefined) {
        return proportional;
      }
      const shown = shownTiersOrLanes(
        masks,
        i_pane,
        tierOrLaneDimension,
        allTiersOrLanes,
      );
      const members = masks?.visibleIndicatorsByPane?.[i_pane] ?? allMembers;
      return {
        tierOrLaneDimension,
        tierOrLaneIndices: shown,
        visibleIndicators: shown.map(() => members),
      };
    },
  );
  const slotCountsByKey = new Map(
    byPane.map(({ visibleIndicators }) => {
      const slotCounts = visibleIndicators.map((indicators) =>
        indicators.length
      );
      return [slotCounts.join(), slotCounts];
    }),
  );
  return {
    byPane,
    distinctSlotCounts: [...slotCountsByKey.values()].filter((slotCounts) =>
      slotCounts.some((n) => n > 0)
    ),
    narrowestSlotExtents: new Map(),
  };
}

// layoutOnly skips primitive generation. Used by getIdealHeight/fitReport
// probes, which only consume the returned layout geometry.
export function measurePane<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  layoutOnly?: boolean,
): { primitives: Primitive[]; layout: PaneLayout } {
  const i_pane = config.i_pane;
  const { mergedStyle, axes, masks } = config.chart;
  const xTextAxisConfig = axes.kind === "category-and-value" &&
      axes.orientation === "vertical" && axes.x.type === "text"
    ? axes.x
    : undefined;
  const yTextAxisConfig = axes.kind === "category-and-value" &&
      axes.orientation === "horizontal"
    ? axes.y
    : undefined;
  const { pane, tier, lane } = config.chart.dataDimensions;
  const paneMember = pane?.members[i_pane];
  const allTiers = getDimensionMembers(tier).map((_, i) => i);
  const allLanes = getDimensionMembers(lane).map((_, i) => i);
  const nTiers = allTiers.length;
  const headerPosition = resolveTierHeaderPosition(
    mergedStyle.tiers.headerPosition,
    lane,
  );

  // Unbalanced tier/lane membership: this pane's visible tier-or-lane subsets
  // (global indices). Space divisions and header-label placement iterate the
  // subset; extent measures (header column width/row height) and every data
  // lookup keep the global set/indices.
  const visibleTiers = masks?.visibleTiersByPane?.[i_pane];
  const visibleLanes = masks?.visibleLanesByPane?.[i_pane];

  const proportionalTiers = yTextAxisConfig
    ? proportionalTiersOrLanes(masks, i_pane, "tier", allTiers)
    : undefined;
  const proportionalLanes = xTextAxisConfig
    ? proportionalTiersOrLanes(masks, i_pane, "lane", allLanes)
    : undefined;
  const proportional = proportionalLanes ?? proportionalTiers;

  const nLaidOutTiers = proportionalTiers
    ? Math.max(1, proportionalTiers.tierOrLaneIndices.length)
    : visibleTiers
    ? Math.max(1, visibleTiers.length)
    : nTiers;

  const maxTierHeaderWidth = config.geometry.innerRcd.w() *
    mergedStyle.tiers.maxHeaderWidthFractionOfPane;

  const headerGap = mergedStyle.tiers.headerGap;

  const {
    value: measuredTierHeaderGapWidth,
    measuredTexts: measuredTierHeaders,
  } = mergedStyle.tiers.hideHeaders
    ? { value: 0, measuredTexts: [] }
    : measureTierHeaders(
      rc,
      tier,
      mergedStyle.text.tierHeaders,
      headerGap,
      maxTierHeaderWidth,
    );

  const tierHeaderAndLabelGapWidth = headerPosition !== "left"
    ? 0
    : measuredTierHeaderGapWidth;

  const tierHeadersAbove = tierHeadersStandAbove(mergedStyle, tier, lane);
  const tierHeaderAndLabelGapHeight = tierHeadersAbove
    ? Math.max(...measuredTierHeaders.map((mt) => mt.dims.h())) + headerGap
    : 0;

  const nLanes = allLanes.length;
  const nLaidOutLanes = proportionalLanes
    ? Math.max(1, proportionalLanes.tierOrLaneIndices.length)
    : visibleLanes
    ? Math.max(1, visibleLanes.length)
    : nLanes;
  const lanes = mergedStyle.lanes;
  const subChartOuterInsets = calculateSubChartOuterInsets(mergedStyle, axes);
  const axisSides = paneAxisSides(mergedStyle, axes, tierHeadersAbove);
  const uniformSubChartWidthFor = (yAxesWidth: number) => {
    const xAxisW = config.geometry.innerRcd.w() - yAxesWidth;
    return (xAxisW -
      (subChartOuterInsets.left +
        Math.max(0, nLaidOutLanes - 1) * lanes.gapX +
        subChartOuterInsets.right)) /
      Math.max(1, nLaidOutLanes);
  };

  const itemDataDimensions: ChartItemDataDimensions = {
    pane,
    tier,
    lane,
    series: config.chart.dataDimensions.series,
    indicator: config.chart.dataDimensions.indicator,
    period: axes.kind === "category-and-value" &&
        axes.orientation === "vertical" && axes.x.type === "period"
      ? {
        name: axes.x.dimension,
        periodType: axes.x.periodType,
        timeMin: axes.x.timeMin,
      }
      : undefined,
  };

  // The pane's sub-charts' content and its tiers or lanes laid out along its
  // category axis, known before the axis is measured, since they decide the
  // slot extent it is measured at. A pane has one slot extent, and each tier
  // or lane is its slots, its stroke reserves and its category clearances,
  // which hold what the axis draws at each end that is not flush and, at an
  // end that makes room, the labels and marks that reach past it, and each
  // label moved off an end that makes none where it is drawn. Their free
  // extent is the equal split's numerator, the uniform extent × their count.
  // The content and the axis's end tick labels are measured at the slots no
  // label narrows and the clearances solved over them; where the clearances
  // narrow the slots, both are measured again at the slots they leave, where
  // a vertical bar's label or a tick label wraps no wider, so the clearances
  // still hold them. Under a slot extent the chart shares across its panes
  // the clearances are the ones its content needs at that slot extent.
  // `tierOrLaneSpacing` is what each tier or lane after the first takes along
  // the axis besides its sub-chart: the gap before it, and on a horizontal
  // chart the tier header above it.
  const resolveCategoryAxis = (
    axesConfig: Extract<typeof axes, { kind: "category-and-value" }>,
    valueAxes: Parameters<typeof resolvePaneContent>[2],
    uniformExtent: number,
    tierOrLaneSpacing: number,
    endTickLabelsAt: (
      slotExtent: number,
    ) => (slotOrder: number[], flush: FlushEnds) => CategoryAxisReach[],
  ): PaneCategoryAxis => {
    const { byPane, distinctSlotCounts, narrowestSlotExtents } =
      config.chartTiersOrLanes;
    const tiersOrLanes = byPane[i_pane];
    const counts = tiersOrLanes.visibleIndicators.map((indicators) =>
      indicators.length
    );
    const freeExtent = uniformExtent * counts.length;
    const axis = categoryAxisOf(axesConfig);
    const marking = categoryAxisMarking(axis, mergedStyle.grid, axisSides);
    const byLayout = tierOrLaneSlots(marking, counts);
    const slotExtentByLayout = (
      slots: CategoryAxisSlots[],
      extent: number,
    ) =>
      layOutTiersOrLanes(
        slots,
        measureCategoryClearance(slots, extent),
        extent,
        undefined,
      ).slotExtent;
    const resolveAt = (slotExtent: number) =>
      resolvePaneContent(
        rc,
        config,
        valueAxes,
        proportional,
        slotExtent,
        itemDataDimensions,
      );
    const slotsAt = (
      subCharts: UnplacedSubChartWithContent[],
      slotExtent: number,
    ): PaneCategoryAxisSlots => {
      const endTickLabels = endTickLabelsAt(slotExtent);
      const reaches = categoryAxisReachesOf(subCharts, axesConfig.orientation);
      return {
        tiersOrLanes: byLayout.map((slots, ordinal): CategoryAxisSlots => ({
          ...slots,
          axisReaches: [
            ...slots.axisReaches,
            ...endTickLabels(
              tiersOrLanes.visibleIndicators[ordinal],
              tierOrLaneFlushEnds(marking.flush, ordinal, counts.length),
            ),
          ],
          reaches: reaches[ordinal] ?? [],
        })),
        along: axis.along,
      };
    };
    const sharedSlotExtent = config.slotExtent;
    // Laid out as the cleared slots are below, so that where no label narrows
    // the slots the two slot extents are equal and the content is resolved
    // once, not again at a slot extent apart from this one by rounding alone.
    const unclearedSlotExtent = sharedSlotExtent ??
      slotExtentByLayout(byLayout, freeExtent);
    const uncleared = resolveAt(unclearedSlotExtent);
    const unclearedSlots = slotsAt(uncleared, unclearedSlotExtent);
    const clearances = sharedSlotExtent === undefined
      ? measureCategoryClearance(unclearedSlots.tiersOrLanes, freeExtent)
      : unclearedSlots.tiersOrLanes.map((slots) =>
        categoryClearanceAt(slots, sharedSlotExtent)
      );
    const { slotExtent, extents } = layOutTiersOrLanes(
      unclearedSlots.tiersOrLanes,
      clearances,
      freeExtent,
      sharedSlotExtent,
    );
    const layout: PaneTierOrLaneLayout = {
      ...tiersOrLanes,
      slotExtent,
      tierOrLaneExtents: extents,
      clearances,
    };
    // The narrowest slot extent any pane draws. Each pane's tiers or lanes,
    // with the members each shows, are laid out by what the axis draws at
    // their ends in this pane's extent, less the spacing of each tier or lane
    // past this pane's count, so every pane finds the same slot extents. This
    // pane's own stands among them: what its content reaches past its ends
    // can narrow it further, and its tick labels wrap at it.
    const nLaidOut = Math.max(1, counts.length);
    const narrowestSlotExtent = sharedSlotExtent ?? Math.min(
      slotExtent,
      memoized(
        narrowestSlotExtents,
        [uniformExtent, nLaidOut, tierOrLaneSpacing].join(),
        () =>
          Math.min(
            ...distinctSlotCounts.map((slotCounts) =>
              slotExtentByLayout(
                tierOrLaneSlots(marking, slotCounts),
                uniformExtent * nLaidOut -
                  (slotCounts.length - nLaidOut) * tierOrLaneSpacing,
              )
            ),
          ),
      ),
    );
    if (slotExtent === unclearedSlotExtent) {
      return {
        subCharts: uncleared,
        slots: unclearedSlots,
        layout,
        narrowestSlotExtent,
      };
    }
    const subCharts = resolveAt(slotExtent);
    return {
      subCharts,
      slots: slotsAt(subCharts, slotExtent),
      layout,
      narrowestSlotExtent,
    };
  };

  const measureAxes = (
    yValueAxisLabelSubChartHeight: number,
    yTextAxisSlotExtent: number,
  ): {
    measuredAxes: MeasuredAxes;
    yAxisWidth: number;
    secondYAxisWidth: number;
    uniformSubChartWidth: number;
    laneLayout?: PaneTierOrLaneLayout;
    categoryAxis?: PaneCategoryAxis;
  } => {
    if (axes.kind === "none") {
      const yAxisWidth = tierHeaderAndLabelGapWidth;
      return {
        measuredAxes: {
          kind: "none",
          xAxisRcd: new RectCoordsDims({
            x: config.geometry.innerRcd.x() + yAxisWidth,
            y: config.geometry.innerRcd.bottomY(),
            w: config.geometry.innerRcd.w() - yAxisWidth,
            h: 0,
          }),
        },
        yAxisWidth,
        secondYAxisWidth: 0,
        uniformSubChartWidth: uniformSubChartWidthFor(yAxisWidth),
      };
    }
    if (axes.kind === "value-and-value") {
      const y = measureYValueAxis(
        rc,
        axes.y,
        mergedStyle.grid,
        config.geometry.innerRcd,
        i_pane,
        tierHeaderAndLabelGapWidth,
        nTiers,
        yValueAxisLabelSubChartHeight,
      );
      const yAxisWidth = y.info.widthIncludingYAxisStrokeWidth;
      const uniformSubChartWidth = uniformSubChartWidthFor(yAxisWidth);
      const x = measureXValueAxis(
        rc,
        config.geometry.innerRcd,
        y.info,
        axes.x,
        mergedStyle.grid,
        i_pane,
        nLanes,
        uniformSubChartWidth,
      );
      return {
        measuredAxes: { kind: "value-and-value", x, y },
        yAxisWidth,
        secondYAxisWidth: 0,
        uniformSubChartWidth,
      };
    }
    switch (axes.orientation) {
      case "vertical": {
        const y = measureYValueAxis(
          rc,
          axes.y,
          mergedStyle.grid,
          config.geometry.innerRcd,
          i_pane,
          tierHeaderAndLabelGapWidth,
          nTiers,
          yValueAxisLabelSubChartHeight,
        );
        const secondY = axes.secondY === undefined
          ? undefined
          : measureSecondYValueAxis(
            rc,
            axes.secondY,
            mergedStyle.grid,
            y,
            i_pane,
            yValueAxisLabelSubChartHeight,
          );
        const yAxisWidth = y.info.widthIncludingYAxisStrokeWidth;
        const secondYAxisWidth = secondY?.info.widthIncludingYAxisStrokeWidth ??
          0;
        const uniformSubChartWidth = uniformSubChartWidthFor(
          yAxisWidth + secondYAxisWidth,
        );
        const innerRcdLeftOfSecondYAxis = config.geometry.innerRcd.getAdjusted(
          (prev) => ({ w: prev.w() - secondYAxisWidth }),
        );
        const categoryAxis = resolveCategoryAxis(
          axes,
          {
            orientation: "vertical",
            first: yValueAxisReading(y),
            second: secondY && yValueAxisReading(secondY),
          },
          uniformSubChartWidth,
          lanes.gapX,
          (slotExtent) =>
            xCategoryAxisEndTickLabels(
              rc,
              innerRcdLeftOfSecondYAxis,
              y.info,
              slotExtent,
              axes.x,
              mergedStyle.grid,
            ),
        );
        const x = measureXCategoryAxis(
          rc,
          innerRcdLeftOfSecondYAxis,
          y.info,
          categoryAxis.layout.slotExtent,
          categoryAxis.narrowestSlotExtent,
          axes.x,
          mergedStyle.grid,
        );
        return {
          measuredAxes: {
            kind: "category-and-value",
            orientation: "vertical",
            x,
            y,
            secondY,
          },
          yAxisWidth,
          secondYAxisWidth,
          uniformSubChartWidth,
          laneLayout: categoryAxis.layout,
          categoryAxis,
        };
      }
      case "horizontal": {
        const y = measureYCategoryAxis(
          rc,
          axes.y,
          mergedStyle.grid,
          config.geometry.innerRcd,
          tierHeaderAndLabelGapWidth,
          yTextAxisSlotExtent,
        );
        const yAxisWidth = y.info.widthIncludingYAxisStrokeWidth;
        const uniformSubChartWidth = uniformSubChartWidthFor(yAxisWidth);
        const x = measureXValueAxis(
          rc,
          config.geometry.innerRcd,
          y.info,
          axes.x,
          mergedStyle.grid,
          i_pane,
          nLanes,
          uniformSubChartWidth,
        );
        return {
          measuredAxes: {
            kind: "category-and-value",
            orientation: "horizontal",
            x,
            y,
          },
          yAxisWidth,
          secondYAxisWidth: 0,
          uniformSubChartWidth,
        };
      }
    }
  };
  const measureAxesAndLaneHeaders = (
    yValueAxisLabelSubChartHeight: number,
    yTextAxisSlotExtent: number,
  ) => {
    const {
      measuredAxes: measuredAxesBeforeLaneHeaders,
      yAxisWidth,
      secondYAxisWidth,
      uniformSubChartWidth,
      laneLayout,
      categoryAxis,
    } = measureAxes(yValueAxisLabelSubChartHeight, yTextAxisSlotExtent);
    const xAxisRcd = measuredAxesBeforeLaneHeaders.kind === "none"
      ? measuredAxesBeforeLaneHeaders.xAxisRcd
      : measuredAxesBeforeLaneHeaders.x.info.xAxisRcd;

    const {
      value: laneHeaderTextHeight,
      measuredTexts: measuredLaneHeaders,
    } = mergedStyle.lanes.hideHeaders
      ? { value: 0, measuredTexts: [] }
      : measureLaneHeaders(
        rc,
        laneLayout === undefined ? () => uniformSubChartWidth : (i_lane) => {
          const ordinal = laneLayout.tierOrLaneIndices.indexOf(i_lane);
          return ordinal < 0
            ? undefined
            : laneLayout.tierOrLaneExtents[ordinal];
        },
        lane,
        mergedStyle,
      );
    const topHeightForLaneHeaders = laneHeaderTextHeight > 0
      ? laneHeaderTextHeight + mergedStyle.lanes.headerGap
      : 0;

    // The second x value axis stands below the lane headers, so its strip is
    // placed once their height is known.
    const measuredAxes: MeasuredAxes =
      measuredAxesBeforeLaneHeaders.kind === "category-and-value" &&
        measuredAxesBeforeLaneHeaders.orientation === "horizontal" &&
        axes.kind === "category-and-value" &&
        axes.orientation === "horizontal" && axes.secondX !== undefined
        ? {
          ...measuredAxesBeforeLaneHeaders,
          secondX: measureSecondXValueAxis(
            rc,
            config.geometry.innerRcd,
            measuredAxesBeforeLaneHeaders.y.info,
            axes.secondX,
            mergedStyle.grid,
            measuredAxesBeforeLaneHeaders.x,
            i_pane,
            config.geometry.innerRcd.y() + topHeightForLaneHeaders,
            uniformSubChartWidth,
          ),
        }
        : measuredAxesBeforeLaneHeaders;
    const secondXAxisHeight = measuredAxes.kind === "category-and-value" &&
        measuredAxes.orientation === "horizontal" &&
        measuredAxes.secondX !== undefined
      ? measuredAxes.secondX.info.xAxisRcd.h()
      : 0;

    const { yAxisRcd, uniformSubChartHeight } = measureYAxisLayout(
      topHeightForLaneHeaders,
      secondXAxisHeight,
      xAxisRcd.h(),
      yAxisWidth,
      subChartOuterInsets,
      mergedStyle.tiers.gapY,
      config.geometry.innerRcd,
      nLaidOutTiers,
      tierHeaderAndLabelGapHeight,
    );
    return {
      measuredAxes,
      yAxisWidth,
      secondYAxisWidth,
      uniformSubChartWidth,
      laneLayout,
      categoryAxis,
      xAxisRcd,
      laneHeaderTextHeight,
      measuredLaneHeaders,
      topHeightForLaneHeaders,
      yAxisRcd,
      uniformSubChartHeight,
    };
  };

  // A y value axis's label wraps at its tier's sub-chart height, which the
  // axes' widths decide, so the axes are measured again at the height each
  // pass leaves until every label fits it or holds a word longer than it. The
  // height a label wraps at only falls, so no pass takes a line away, and a
  // pass that adds none leaves the axes' widths and the height as they were,
  // which ends the passes: they end within the labels' word count. A
  // horizontal chart's category axis runs along its tiers, whose height the
  // passes leave.
  const measureAxesAt = (yTextAxisSlotExtent: number) => {
    let yValueAxisLabelSubChartHeight = Number.POSITIVE_INFINITY;
    let pass = measureAxesAndLaneHeaders(
      yValueAxisLabelSubChartHeight,
      yTextAxisSlotExtent,
    );
    while (
      pass.uniformSubChartHeight < yValueAxisLabelSubChartHeight &&
      yValueAxisLabelsOf(pass.measuredAxes).some((mAxisLabel) =>
        mAxisLabel.dims.h() > pass.uniformSubChartHeight
      )
    ) {
      yValueAxisLabelSubChartHeight = pass.uniformSubChartHeight;
      pass = measureAxesAndLaneHeaders(
        yValueAxisLabelSubChartHeight,
        yTextAxisSlotExtent,
      );
    }
    const { measuredAxes } = pass;
    const categoryAxis = axes.kind === "category-and-value" &&
        measuredAxes.kind === "category-and-value" &&
        measuredAxes.orientation === "horizontal"
      ? resolveCategoryAxis(
        axes,
        {
          orientation: "horizontal",
          first: xValueAxisReading(measuredAxes.x),
          second: measuredAxes.secondX &&
            xValueAxisReading(measuredAxes.secondX),
        },
        pass.uniformSubChartHeight,
        mergedStyle.tiers.gapY + tierHeaderAndLabelGapHeight,
        () => (slotOrder, flush) =>
          yTextAxisEndTickLabels(
            rc,
            slotOrder.map((i) => measuredAxes.y.config.indicatorMembers[i]),
            measuredAxes.y.config.axisStyle,
            measuredAxes.y.info.maxTickLabelW,
            flush,
          ),
      )
      : pass.categoryAxis;
    return { ...pass, categoryAxis };
  };

  // A y text axis decides whether its labels stand past its ticks at the
  // narrowest slot extent any pane's tiers take, as an x text axis does, so
  // every pane stands its labels at one distance and its y axis at one width;
  // its own width helps decide that slot extent. Proportional panes give it
  // beforehand. Otherwise the pane is measured with the labels beside the
  // ticks, and where a label is taller than that slot extent as that measure
  // resolves it, measured again with them past the ticks: the wider y axis
  // leaves the x value axis's label and the lane headers no more width to
  // wrap in, so the tiers' slots are no taller and the labels still cross.
  const firstMeasure = measureAxesAt(
    config.slotExtent ?? Number.POSITIVE_INFINITY,
  );
  const yTextTickLabelsCrossAt = slotExtentWhereYTextTickLabelsCross(
    firstMeasure.measuredAxes,
    firstMeasure.categoryAxis,
  );
  const {
    measuredAxes,
    yAxisWidth,
    secondYAxisWidth,
    uniformSubChartWidth,
    laneLayout,
    xAxisRcd,
    laneHeaderTextHeight,
    measuredLaneHeaders,
    topHeightForLaneHeaders,
    yAxisRcd,
    uniformSubChartHeight,
    categoryAxis,
  } = yTextTickLabelsCrossAt === undefined
    ? firstMeasure
    : measureAxesAt(yTextTickLabelsCrossAt);
  const tierLayout = laneLayout === undefined
    ? categoryAxis?.layout
    : undefined;
  const tierOrLaneLayout = laneLayout ?? tierLayout;

  const secondYAxisRcd = measuredAxes.kind === "category-and-value" &&
      measuredAxes.orientation === "vertical" &&
      measuredAxes.secondY !== undefined
    ? new RectCoordsDims({
      x: config.geometry.innerRcd.rightX() - secondYAxisWidth,
      y: yAxisRcd.y(),
      w: secondYAxisWidth,
      h: yAxisRcd.h(),
    })
    : undefined;

  const measured = {
    axes: measuredAxes,
    axisSides,
    yAxisRcd,
    secondYAxisRcd,
    subChartOuterInsets,
    uniformSubChartHeight,
    uniformSubChartWidth,
    topHeightForLaneHeaders,
    tierHeaderAndLabelGapHeight,
    tierOrLaneLayout,
    categoryAxis,
  };

  const labelPrimitives: Primitive[] = [];

  if (config.paneHeader) {
    const panePadding = new Padding(mergedStyle.panes.padding);
    // The header hugs its sub-chart: the row's header strip may be taller than
    // this header, and the slack belongs above it, not between it and the
    // chart it names.
    const paneHeaderRcd = new RectCoordsDims({
      x: config.geometry.outerRcd.x() + panePadding.pl(),
      y: config.geometry.innerRcd.y() - mergedStyle.panes.headerGap -
        config.paneHeader.dims.h(),
      w: config.geometry.outerRcd.w() - panePadding.pl() - panePadding.pr(),
      h: config.paneHeader.dims.h(),
    });
    labelPrimitives.push(withPaintedBounds({
      type: "chart-header",
      key: `pane-header-${i_pane}`,
      ...hitIdentity(
        buildItem([itemCoordinate(pane?.name, paneMember)]),
        "header",
        paneHeaderRcd,
      ),
      alignRcd: paneHeaderRcd,
      zIndex: Z_INDEX.LABEL,
      meta: { headerType: "pane", i_pane, paneMember },
      mText: config.paneHeader,
      alignH: mergedStyle.panes.headerAlignH,
      alignV: "top",
    }));
  }

  labelPrimitives.push(
    ...tierHeaderLabelPrimitives(
      measuredTierHeaders,
      tierLayout?.tierOrLaneIndices ?? visibleTiers ?? allTiers,
      yAxisRcd,
      yAxisRcd.y() + subChartOuterInsets.top,
      uniformSubChartHeight,
      tierHeaderAndLabelGapWidth,
      tierHeaderAndLabelGapHeight,
      { ...mergedStyle.tiers, headerPosition },
      config.geometry.innerRcd,
      secondYAxisWidth,
      i_pane,
      pane,
      tier,
      tierLayout?.tierOrLaneExtents,
    ),
  );

  const laneHeaderStripRcd = new RectCoordsDims({
    x: xAxisRcd.x(),
    y: config.geometry.innerRcd.y(),
    w: config.geometry.innerRcd.rightX() - secondYAxisWidth - xAxisRcd.x(),
    h: laneHeaderTextHeight,
  });
  labelPrimitives.push(
    ...laneHeaderLabelPrimitives(
      measuredLaneHeaders,
      laneLayout?.tierOrLaneIndices ?? visibleLanes ?? allLanes,
      laneHeaderStripRcd,
      uniformSubChartWidth,
      subChartOuterInsets.left,
      lanes.gapX,
      lanes.headerAlignH,
      i_pane,
      pane,
      lane,
      laneLayout?.tierOrLaneExtents,
    ),
  );

  // A layout-only probe builds the sub-charts too: the floor holds each value
  // axis's clearance, and a chart-oh's natural target each centre label
  // across its bar, which the sub-charts' content decides.
  const {
    subCharts,
    minValueClearanceSubChartHeight,
    minValueClearanceSubChartWidth,
    minCenterLabelSlotExtent,
  } = buildSubCharts(rc, config, measured, itemDataDimensions);
  const layout: PaneLayout = {
    uniformSubChartHeight: measured.uniformSubChartHeight,
    uniformSubChartWidth: measured.uniformSubChartWidth,
    topHeightForLaneHeaders: measured.topHeightForLaneHeaders,
    tierHeaderAndLabelGapHeight: measured.tierHeaderAndLabelGapHeight,
    yAxesWidth: yAxisWidth + secondYAxisWidth,
    paneInnerWidth: config.geometry.innerRcd.w(),
    minValueClearanceSubChartHeight,
    minValueClearanceSubChartWidth,
    minCenterLabelSlotExtent,
    categoryAxis: categoryAxis?.slots,
    nProportionalSlots: proportional
      ? proportional.visibleIndicators.reduce(
        (a, indicators) => a + indicators.length,
        0,
      )
      : undefined,
    nProportionalTiersOrLanes: proportional
      ? proportional.tierOrLaneIndices.length
      : undefined,
  };
  if (layoutOnly) {
    return { primitives: [], layout };
  }
  return {
    primitives: [
      ...labelPrimitives,
      ...generatePaneContentPrimitives(
        rc,
        config,
        measured,
        subCharts,
        itemDataDimensions,
      ),
    ],
    layout,
  };
}

// The narrowest slot extent any pane of a horizontal chart draws, where its y
// text axis stood its labels beside its ticks and one is taller than it.
function slotExtentWhereYTextTickLabelsCross(
  measuredAxes: MeasuredAxes,
  categoryAxis: PaneCategoryAxis | undefined,
): number | undefined {
  if (
    measuredAxes.kind !== "category-and-value" ||
    measuredAxes.orientation !== "horizontal" ||
    categoryAxis === undefined ||
    measuredAxes.y.info.tickLabelsPastTicks
  ) {
    return undefined;
  }
  const { narrowestSlotExtent } = categoryAxis;
  return measuredAxes.y.info.maxTickLabelH > narrowestSlotExtent
    ? narrowestSlotExtent
    : undefined;
}

function yValueAxisLabelsOf(measuredAxes: MeasuredAxes): MeasuredText[] {
  const yValueAxes = measuredAxes.kind === "value-and-value"
    ? [measuredAxes.y]
    : measuredAxes.kind === "category-and-value" &&
        measuredAxes.orientation === "vertical"
    ? [measuredAxes.y, measuredAxes.secondY]
    : [];
  return yValueAxes.flatMap((yAxis) => yAxis?.info.mAxisLabel ?? []);
}

export function estimateTierHeaderAndLabelGapWidth(
  rc: RenderContext,
  tier: DataDimension | undefined,
  lane: DataDimension | undefined,
  s: MergedChartStyleBase,
): number {
  if (s.tiers.hideHeaders) return 0;
  if (resolveTierHeaderPosition(s.tiers.headerPosition, lane) !== "left") {
    return 0;
  }
  return measureTierHeaders(
    rc,
    tier,
    s.text.tierHeaders,
    s.tiers.headerGap,
    Number.POSITIVE_INFINITY,
  ).value;
}

function measureTierHeaders(
  rc: RenderContext,
  tier: DataDimension | undefined,
  tierHeadersTextStyle: TextInfoUnkeyed,
  labelGap: number,
  maxWidth: number,
): { value: number; measuredTexts: MeasuredText[] } {
  if (tier === undefined || tier.members.length < 2) {
    return { value: 0, measuredTexts: [] };
  }
  const measuredTexts: MeasuredText[] = [];
  let maxMeasuredWidth = 0;
  for (const tierMember of tier.members) {
    const mText = rc.mText(
      tierMember.label,
      tierHeadersTextStyle,
      maxWidth,
    );
    measuredTexts.push(mText);
    maxMeasuredWidth = Math.max(maxMeasuredWidth, mText.dims.w());
  }
  return { value: maxMeasuredWidth + labelGap, measuredTexts };
}

// Each lane's header wraps at its lane's extent, which differs from lane to
// lane along a vertical chart's category axis. measuredTexts stays indexed by
// GLOBAL lane index; a lane this pane does not show, whose extent is
// undefined, is measured unwrapped only to keep the array dense (it is never
// placed) and is excluded from the reserved height.
function measureLaneHeaders(
  rc: RenderContext,
  laneExtentOf: (i_lane: number) => number | undefined,
  lane: DataDimension | undefined,
  s: MergedChartStyleBase,
): { value: number; measuredTexts: MeasuredText[] } {
  if (lane === undefined || lane.members.length < 2) {
    return { value: 0, measuredTexts: [] };
  }
  const measuredTexts: MeasuredText[] = [];
  let maxHeight = 0;
  for (const [i_lane, laneMember] of lane.members.entries()) {
    const extent = laneExtentOf(i_lane);
    const mText = rc.mText(
      laneMember.label,
      s.text.laneHeaders,
      extent ?? Number.POSITIVE_INFINITY,
    );
    measuredTexts.push(mText);
    if (extent !== undefined) {
      maxHeight = Math.max(maxHeight, mText.dims.h());
    }
  }
  return { value: maxHeight, measuredTexts };
}

function tierHeaderLabelPrimitives(
  measuredTexts: MeasuredText[],
  // Global tier indices to place, in tier order (the visible subset under
  // unbalanced membership; all tiers when balanced). Positions run by tier
  // ordinal; keys/meta keep the global index.
  tierIndices: number[],
  yAxisRcd: RectCoordsDims,
  // Where the first tier starts: below the sub-charts' top inset.
  firstTierY: number,
  uniformSubChartHeight: number,
  tierHeaderAndLabelGapWidth: number,
  tierHeaderAndLabelGapHeight: number,
  tiers: {
    gapY: number;
    headerGap: number;
    headerAlignH: "left" | "center" | "right";
    headerAlignV: "top" | "middle";
    headerPosition: "left" | "above-axis" | "above-sub-chart";
  },
  innerRcd: RectCoordsDims,
  secondYAxisWidth: number,
  i_pane: number,
  pane: DataDimension | undefined,
  tier: DataDimension | undefined,
  // Tiers along a horizontal chart's category axis: per-tier extents parallel
  // to tierIndices. Absent = uniform uniformSubChartHeight per tier.
  tierOrLaneExtents?: number[],
): ChartHeaderPrimitive[] {
  if (measuredTexts.length === 0) return [];

  const paneMember = pane?.members[i_pane];
  const tierIdentity = (i_tier: number, tierHeaderRcd: RectCoordsDims) =>
    hitIdentity(
      buildItem([
        itemCoordinate(pane?.name, paneMember),
        itemCoordinate(tier?.name, tier?.members[i_tier]),
      ]),
      "header",
      tierHeaderRcd,
    );
  const primitives: ChartHeaderPrimitive[] = [];

  if (tiers.headerPosition !== "left") {
    // A header above the axis spans the second y axis too; one above the
    // sub-chart ends where the sub-charts end.
    const [boundsX, boundsRightX] = tiers.headerPosition === "above-axis"
      ? [yAxisRcd.x(), innerRcd.rightX()]
      : [yAxisRcd.rightX(), innerRcd.rightX() - secondYAxisWidth];
    const boundsW = boundsRightX - boundsX;
    let currentY = firstTierY;

    for (
      let tierOrLaneOrdinal = 0;
      tierOrLaneOrdinal < tierIndices.length;
      tierOrLaneOrdinal++
    ) {
      const i_tier = tierIndices[tierOrLaneOrdinal];
      const tierOrLaneExtent = tierOrLaneExtents?.[tierOrLaneOrdinal] ??
        uniformSubChartHeight;
      const tierHeaderRcd = new RectCoordsDims({
        x: boundsX,
        y: currentY,
        w: boundsW,
        h: tierHeaderAndLabelGapHeight,
      });
      primitives.push(withPaintedBounds({
        type: "chart-header",
        key: `tier-header-${i_pane}-${i_tier}`,
        ...tierIdentity(i_tier, tierHeaderRcd),
        alignRcd: tierHeaderRcd,
        zIndex: Z_INDEX.LABEL,
        meta: {
          headerType: "tier",
          i_pane,
          i_tier,
          paneMember,
          tierMember: tier?.members[i_tier],
        },
        mText: measuredTexts[i_tier],
        alignH: tiers.headerAlignH,
        alignV: "top",
      }));
      currentY += tierHeaderAndLabelGapHeight + tierOrLaneExtent + tiers.gapY;
    }
  } else {
    let currentY = firstTierY;

    for (
      let tierOrLaneOrdinal = 0;
      tierOrLaneOrdinal < tierIndices.length;
      tierOrLaneOrdinal++
    ) {
      const i_tier = tierIndices[tierOrLaneOrdinal];
      const tierOrLaneExtent = tierOrLaneExtents?.[tierOrLaneOrdinal] ??
        uniformSubChartHeight;
      const tierHeaderRcd = new RectCoordsDims({
        x: yAxisRcd.x(),
        y: currentY,
        w: tierHeaderAndLabelGapWidth - tiers.headerGap,
        h: tierOrLaneExtent,
      });
      primitives.push(withPaintedBounds({
        type: "chart-header",
        key: `tier-header-${i_pane}-${i_tier}`,
        ...tierIdentity(i_tier, tierHeaderRcd),
        alignRcd: tierHeaderRcd,
        zIndex: Z_INDEX.LABEL,
        meta: {
          headerType: "tier",
          i_pane,
          i_tier,
          paneMember,
          tierMember: tier?.members[i_tier],
        },
        mText: measuredTexts[i_tier],
        alignH: tiers.headerAlignH,
        alignV: tiers.headerAlignV,
      }));
      currentY += tierOrLaneExtent + tiers.gapY;
    }
  }

  return primitives;
}

function laneHeaderLabelPrimitives(
  measuredTexts: MeasuredText[],
  // Global lane indices to place, in lane order (the visible subset under
  // unbalanced membership; all lanes when balanced). Positions run by lane
  // ordinal; keys/meta keep the global index.
  laneIndices: number[],
  laneHeaderStripRcd: RectCoordsDims,
  uniformSubChartWidth: number,
  subChartsLeftInset: number,
  laneGapX: number,
  headerAlignH: "left" | "center" | "right",
  i_pane: number,
  pane: DataDimension | undefined,
  lane: DataDimension | undefined,
  // Lanes along a vertical chart's category axis: per-lane extents parallel
  // to laneIndices. Absent = uniform uniformSubChartWidth per lane.
  tierOrLaneExtents?: number[],
): ChartHeaderPrimitive[] {
  if (measuredTexts.length === 0) return [];

  const paneMember = pane?.members[i_pane];
  const primitives: ChartHeaderPrimitive[] = [];
  let currentX = laneHeaderStripRcd.x() + subChartsLeftInset;

  for (
    let tierOrLaneOrdinal = 0;
    tierOrLaneOrdinal < laneIndices.length;
    tierOrLaneOrdinal++
  ) {
    const i_lane = laneIndices[tierOrLaneOrdinal];
    const tierOrLaneExtent = tierOrLaneExtents?.[tierOrLaneOrdinal] ??
      uniformSubChartWidth;
    const laneHeaderRcd = new RectCoordsDims({
      x: currentX,
      y: laneHeaderStripRcd.y(),
      w: tierOrLaneExtent,
      h: laneHeaderStripRcd.h(),
    });
    const laneMember = lane?.members[i_lane];
    primitives.push(withPaintedBounds({
      type: "chart-header",
      key: `lane-header-${i_pane}-${i_lane}`,
      ...hitIdentity(
        buildItem([
          itemCoordinate(pane?.name, paneMember),
          itemCoordinate(lane?.name, laneMember),
        ]),
        "header",
        laneHeaderRcd,
      ),
      alignRcd: laneHeaderRcd,
      zIndex: Z_INDEX.LABEL,
      meta: {
        headerType: "lane",
        i_pane,
        i_lane,
        paneMember,
        laneMember,
      },
      mText: measuredTexts[i_lane],
      alignH: headerAlignH,
      alignV: "bottom",
    }));
    currentX += tierOrLaneExtent + laneGapX;
  }

  return primitives;
}
