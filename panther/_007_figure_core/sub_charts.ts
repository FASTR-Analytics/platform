// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  getValueAxisValueRange,
  type MeasuredYAxis,
} from "./_axes/measure_y_axis.ts";
import {
  getXValueAxisValueRange,
  type MeasuredXAxis,
} from "./_axes/measure_x_axis.ts";
import {
  type CategoryAxisEnd,
  type CategoryAxisReach,
  type EndsMakingRoom,
  type PaneCategoryAxisSlots,
  slotCoord,
  type SlotLayout,
} from "./_axes/slot_layout.ts";
import type { ValueAxisMapping } from "./_content/calculate_mapped_coordinates.ts";
import {
  type AnchoredValueAxisReach,
  dataLabelOffCategoryEnd,
  dataLabelOffStart,
  referenceLineLabelOffStart,
  type ResolvedReferenceLine,
  type ScatterSubChartContent,
  type SubChartContent,
} from "./_content/content_generation_types.ts";
import {
  type ContentStyleMemo,
  createContentStyleMemo,
} from "./_content/content_style_memo.ts";
import {
  categoryAndValueReferenceLineRcd,
  type ReferenceLineContext,
  resolveReferenceLines,
  scatterReferenceLineRcds,
} from "./_content/generate_reference_line_primitives.ts";
import { centerLabelSlotExtent } from "./_content/generate_bar_primitives.ts";
import { scatterValueAxisMappings } from "./_content/generate_scatter_primitives.ts";
import {
  measureValueClearance,
  minValueClearanceExtent,
  reachAtFraction,
  reachPastStart,
  referenceLineReaches,
  type ValueAxisReachAtFraction,
  type ValueClearanceParts,
  valueReaches,
} from "./_content/measure_value_clearance.ts";
import {
  catExtentOfRect,
  growAtCategoryAxisEnds,
  growOnValueAxisStartSide,
  type Orientation,
  valueAxisExtentOfRect,
} from "./_content/orientation_helpers.ts";
import { resolveScatterSubChartContent } from "./_content/resolve_scatter_sub_chart_content.ts";
import { resolveSubChartContent } from "./_content/resolve_sub_chart_content.ts";
import {
  type ChartAxesConfig,
  getSecondValueAxisSeriesMemberIds,
  getValueAxisOfSeries,
} from "./_axes/axis_configs.ts";
import type {
  ChartValueAxis,
  MeasuredText,
  MergedGridStyle,
  RenderContext,
  TextInfoUnkeyed,
} from "./deps.ts";
import {
  assertNotUndefined,
  getDimensionMembers,
  RectCoordsDims,
} from "./deps.ts";
import type { ChartItemDataDimensions } from "./chart_items.ts";
import type { ChartComponentSizes } from "./chart_size_helpers.ts";
import type { ChartValues } from "./common_data_transform.ts";
import {
  type AxisSides,
  subChartAxisSides,
  type SubChartOuterInsets,
} from "./dimension_helpers.ts";
import type {
  MeasuredAxes,
  MeasurePaneConfig,
  PaneTierOrLaneLayout,
  ProportionalTiersOrLanes,
} from "./measure_types.ts";
import { getSubChartMembers } from "./sub_chart_members.ts";
import {
  clampOverhangClearance,
  type OverhangClearance,
  type ValueRange,
} from "./types.ts";

// `axisSides`: the sides of its rect an axis line stands against, from its
// tier and lane ordinals among those its pane shows (`subChartAxisSides`).
export type SubChart =
  | {
    kind: "category-and-value";
    i_pane: number;
    i_tier: number;
    i_lane: number;
    tierOrdinal: number;
    laneOrdinal: number;
    rcd: RectCoordsDims;
    plotAreaRcd: RectCoordsDims;
    axisSides: AxisSides;
    nValues: number;
    nSlots: number;
    slotOrder: number[];
    positionOrdinals: (number | undefined)[];
    slots: SlotLayout;
    valueRange: ValueRange;
    secondValueRange: ValueRange | undefined;
    seriesValueAxes: ChartValueAxis[];
    valueClearance: OverhangClearance;
    content: SubChartContent;
  }
  | {
    kind: "value-and-value";
    i_pane: number;
    i_tier: number;
    i_lane: number;
    tierOrdinal: number;
    laneOrdinal: number;
    rcd: RectCoordsDims;
    plotAreaRcd: RectCoordsDims;
    axisSides: AxisSides;
    xValueRange: ValueRange;
    yValueRange: ValueRange;
    xValueClearance: OverhangClearance;
    yValueClearance: OverhangClearance;
    content: ScatterSubChartContent;
  }
  | {
    kind: "none";
    i_pane: number;
    i_tier: number;
    i_lane: number;
    tierOrdinal: number;
    laneOrdinal: number;
    rcd: RectCoordsDims;
    plotAreaRcd: RectCoordsDims;
    axisSides: AxisSides;
  };

type ChartValuesAndUncertainty = {
  values: ChartValues;
  uncertaintyValues?: {
    ub: ChartValues;
    lb: ChartValues;
  };
};

export function chartValuesAndUncertainty<TData>(
  config: MeasurePaneConfig<TData>,
): ChartValuesAndUncertainty {
  return config.chart.transformedData as TData & ChartValuesAndUncertainty;
}

// A pane's sub-charts, the least sub-chart height and width at which each of
// its value axes' clearances holds every part within its clamp, 0 along a
// direction no value axis runs, and the least slot extent at which each
// centre label its bars draw, its bar long enough for it, fits across its
// bar, 0 where no label counts and on a pane with no category axis.
export type PaneSubCharts = {
  subCharts: SubChart[];
  minValueClearanceSubChartHeight: number;
  minValueClearanceSubChartWidth: number;
  minCenterLabelSlotExtent: number;
};

// A category-and-value sub-chart before it is placed: its place among the
// pane's tiers and lanes, its slot order and its value ranges, against which
// its content is resolved before its rect and its slots are known.
export type UnplacedSubChart = Omit<
  Extract<SubChart, { kind: "category-and-value" }>,
  "rcd" | "plotAreaRcd" | "axisSides" | "slots" | "valueClearance" | "content"
>;

export type UnplacedSubChartWithContent = UnplacedSubChart & {
  content: Omit<SubChartContent, "resolvedReferenceLines">;
};

// What a sub-chart's content reads of a value axis its series are drawn
// against: its drawn range in the sub-chart's tier or lane.
export type ValueAxisReading = {
  rangeOf: (subChart: { i_tier: number; i_lane: number }) => ValueRange;
};

export function yValueAxisReading(
  yAxis: Extract<MeasuredYAxis, { type: "value" }>,
): ValueAxisReading {
  return {
    rangeOf: (subChart) => getValueAxisValueRange(yAxis, subChart.i_tier),
  };
}

export function xValueAxisReading(
  xAxis: Extract<MeasuredXAxis, { type: "value" }>,
): ValueAxisReading {
  return {
    rangeOf: (subChart) => getXValueAxisValueRange(xAxis, subChart.i_lane),
  };
}

type SubChartPlace = {
  i_tier: number;
  i_lane: number;
  tierOrdinal: number;
  laneOrdinal: number;
};

// A sub-chart placed in its pane, before its plot area, which what it draws
// decides on a chart with axes.
type SubChartGeometry = Omit<
  Extract<SubChart, { kind: "none" }>,
  "plotAreaRcd"
>;

// The tiers and the lanes a pane shows: of a pane's tiers or lanes laid out
// by their own slot counts, those it shows a slot of.
function tierAndLaneIndices<TData>(
  config: MeasurePaneConfig<TData>,
  proportional: ProportionalTiersOrLanes | undefined,
): { tierIndices: number[]; laneIndices: number[] } {
  const { dataDimensions, masks } = config.chart;
  const indicesOf = (
    dimension: "tier" | "lane",
    visibleByPane: number[][] | undefined,
  ) =>
    proportional?.tierOrLaneDimension === dimension
      ? proportional.tierOrLaneIndices
      : visibleByPane?.[config.i_pane] ??
        getDimensionMembers(dataDimensions[dimension]).map((_, i) => i);
  return {
    tierIndices: indicesOf("tier", masks?.visibleTiersByPane),
    laneIndices: indicesOf("lane", masks?.visibleLanesByPane),
  };
}

// Every sub-chart's place in the pane, tier by tier, as buildSubCharts lays
// them out.
function subChartPlaces<TData>(
  config: MeasurePaneConfig<TData>,
  proportional: ProportionalTiersOrLanes | undefined,
): SubChartPlace[] {
  const { tierIndices, laneIndices } = tierAndLaneIndices(config, proportional);
  return tierIndices.flatMap((i_tier, tierOrdinal) =>
    laneIndices.map((i_lane, laneOrdinal) => ({
      i_tier,
      i_lane,
      tierOrdinal,
      laneOrdinal,
    }))
  );
}

// A pane's category axis as its slots' marking reads it: a horizontal chart's
// y text axis and a vertical chart's x text axis, each with its ticks where
// its style stands them, or a vertical chart's period axis, with its ticks at
// its slots' sides.
export function categoryAxisOf(
  axes: Extract<ChartAxesConfig, { kind: "category-and-value" }>,
): NonNullable<ChartComponentSizes["categoryAxis"]> {
  if (axes.orientation === "horizontal") {
    return {
      axisType: "text",
      tickPosition: axes.y.axisStyle.tickPosition,
      along: "height",
    };
  }
  return axes.x.type === "text"
    ? {
      axisType: "text",
      tickPosition: axes.x.axisStyle.tickPosition,
      along: "width",
    }
    : { axisType: "period", tickPosition: "sides", along: "width" };
}

// Each sub-chart's content, resolved before its category axis is measured,
// since its labels and marks decide the category clearance, which decides
// the slot extent the axis is measured at. `slotExtent` is the one the
// clearance leaves, at which a vertical bar's label wraps.
export function resolvePaneContent<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  valueAxes: {
    orientation: Orientation;
    first: ValueAxisReading;
    second: ValueAxisReading | undefined;
  },
  proportional: ProportionalTiersOrLanes | undefined,
  slotExtent: number,
  itemDataDimensions: ChartItemDataDimensions,
): UnplacedSubChartWithContent[] {
  const i_pane = config.i_pane;
  const { mergedStyle, dataDimensions, masks, axes } = config.chart;
  if (axes.kind !== "category-and-value") {
    throw new Error("Only a category-and-value chart has category content");
  }
  const nValues = axes.orientation === "horizontal"
    ? axes.y.indicatorMembers.length
    : axes.x.type === "text"
    ? axes.x.indicatorMembers.length
    : axes.x.nTimePoints;
  const visibleIndicators = masks?.visibleIndicatorsByPane?.[i_pane];
  const valueAxisOfSeries = getValueAxisOfSeries(
    dataDimensions.series,
    getSecondValueAxisSeriesMemberIds(axes),
  );
  const seriesValueAxes = getDimensionMembers(dataDimensions.series).map(
    (_, i_series) => valueAxisOfSeries(i_series),
  );
  const valuesAndUncertainty = chartValuesAndUncertainty(config);
  return subChartPlaces(config, proportional).map((place) => {
    const slotOrder = proportional?.visibleIndicators[
      proportional.tierOrLaneDimension === "tier"
        ? place.tierOrdinal
        : place.laneOrdinal
    ] ??
      visibleIndicators ??
      Array.from({ length: nValues }, (_, i) => i);
    const subChart: UnplacedSubChart = {
      kind: "category-and-value",
      i_pane,
      ...place,
      nValues,
      nSlots: slotOrder.length,
      slotOrder,
      positionOrdinals: buildPositionOrdinals(slotOrder, nValues),
      valueRange: valueAxes.first.rangeOf(place),
      secondValueRange: valueAxes.second?.rangeOf(place),
      seriesValueAxes,
    };
    return {
      ...subChart,
      content: resolveSubChartContent(rc, subChart, {
        seriesValues:
          valuesAndUncertainty.values[i_pane][place.i_tier][place.i_lane],
        uncertaintyUbSeriesValues: valuesAndUncertainty.uncertaintyValues
          ?.ub[i_pane][place.i_tier][place.i_lane],
        uncertaintyLbSeriesValues: valuesAndUncertainty.uncertaintyValues
          ?.lb[i_pane][place.i_tier][place.i_lane],
        orientation: valueAxes.orientation,
        slotExtent,
        itemDataDimensions,
        contentStyle: mergedStyle.content,
        dataLabelsTextStyle: mergedStyle.text.dataLabels,
        contentStyleMemo: config.chart.contentStyleMemo ??
          createContentStyleMemo(),
      }),
    };
  });
}

// The reaches along the category axis of every data label, cascade arrow
// label and mark a pane's sub-charts draw, by the ordinal of the tier or lane
// whose slots they stand in: a lane's on a vertical chart, whose category
// axis runs along its lanes, and a tier's on a horizontal one.
export function categoryAxisReachesOf(
  subCharts: UnplacedSubChartWithContent[],
  orientation: Orientation,
): CategoryAxisReach[][] {
  const byTierOrLane = Map.groupBy(
    subCharts,
    (subChart) =>
      orientation === "vertical" ? subChart.laneOrdinal : subChart.tierOrdinal,
  );
  return Array.from(
    { length: Math.max(0, ...byTierOrLane.keys()) + 1 },
    (_, ordinal) =>
      (byTierOrLane.get(ordinal) ?? []).flatMap(({ content }) => [
        ...content.resolvedValues.flat().flatMap((resolvedValue) =>
          resolvedValue === undefined ? [] : [
            ...(resolvedValue.label === undefined
              ? []
              : [resolvedValue.label.categoryAxisReach]),
            ...resolvedValue.markCategoryAxisReaches,
          ]
        ),
        ...content.resolvedCascadeArrows.flatMap((arrow) =>
          arrow.label === undefined ? [] : [arrow.label.categoryAxisReach]
        ),
      ]),
  );
}

// The plot area of a chart with no axes, the rect its marks are drawn within,
// clipped to it: its sub-chart grown by half its grid line stroke, which its
// outer insets keep inside its pane. A chart with axes grows its sub-chart
// only at each end that makes no room, by the furthest mark drawn past it
// (`onNoRoomEnds`, `onScatterStarts`).
export function subChartPlotArea(
  subChartRcd: RectCoordsDims,
  gridLineStrokeWidth: number,
): RectCoordsDims {
  return subChartRcd.getPadded(-gridLineStrokeWidth / 2);
}

export function buildSubCharts<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  measured: {
    axes: MeasuredAxes;
    axisSides: AxisSides;
    yAxisRcd: RectCoordsDims;
    subChartOuterInsets: SubChartOuterInsets;
    uniformSubChartHeight: number;
    uniformSubChartWidth: number;
    tierHeaderAndLabelGapHeight: number;
    categoryAxis?: {
      subCharts: UnplacedSubChartWithContent[];
      slots: PaneCategoryAxisSlots;
      layout: PaneTierOrLaneLayout;
    };
  },
  itemDataDimensions: ChartItemDataDimensions,
): PaneSubCharts {
  const i_pane = config.i_pane;
  const { mergedStyle, dataDimensions } = config.chart;
  const { axes } = measured;
  const tierOrLaneLayout = measured.categoryAxis?.layout;
  const tierMembers = getDimensionMembers(dataDimensions.tier);
  const laneMembers = getDimensionMembers(dataDimensions.lane);

  const tierLayout = tierOrLaneLayout?.tierOrLaneDimension === "tier"
    ? tierOrLaneLayout
    : undefined;
  const laneLayout = tierOrLaneLayout?.tierOrLaneDimension === "lane"
    ? tierOrLaneLayout
    : undefined;
  const { tierIndices, laneIndices } = tierAndLaneIndices(
    config,
    tierOrLaneLayout,
  );
  const shown = { nTiers: tierIndices.length, nLanes: laneIndices.length };

  const geometry: SubChartGeometry[] = [];
  let y = measured.yAxisRcd.y() + measured.subChartOuterInsets.top +
    measured.tierHeaderAndLabelGapHeight;
  tierIndices.forEach((i_tier, tierOrdinal) => {
    const h = tierLayout?.tierOrLaneExtents[tierOrdinal] ??
      measured.uniformSubChartHeight;
    let x = measured.yAxisRcd.rightX() + measured.subChartOuterInsets.left;
    laneIndices.forEach((i_lane, laneOrdinal) => {
      const w = laneLayout?.tierOrLaneExtents[laneOrdinal] ??
        measured.uniformSubChartWidth;
      geometry.push({
        kind: "none",
        i_pane,
        i_tier,
        i_lane,
        tierOrdinal,
        laneOrdinal,
        rcd: new RectCoordsDims({ x, y, w, h }),
        axisSides: subChartAxisSides(
          measured.axisSides,
          { tierOrdinal, laneOrdinal },
          shown,
        ),
      });
      x += w + mergedStyle.lanes.gapX;
    });
    y += h + mergedStyle.tiers.gapY + measured.tierHeaderAndLabelGapHeight;
  });

  if (axes.kind === "none") {
    return {
      subCharts: geometry.map((g) => ({
        ...g,
        plotAreaRcd: subChartPlotArea(
          g.rcd,
          mergedStyle.grid.gridLineStrokeWidth,
        ),
      })),
      minValueClearanceSubChartHeight: 0,
      minValueClearanceSubChartWidth: 0,
      minCenterLabelSlotExtent: 0,
    };
  }
  const contentStyleMemo = config.chart.contentStyleMemo ??
    createContentStyleMemo();
  const referenceLineContext = (
    subChart: { i_tier: number; i_lane: number },
  ): ReferenceLineContext => ({
    i_pane,
    i_tier: subChart.i_tier,
    i_lane: subChart.i_lane,
    nPanes: getDimensionMembers(dataDimensions.pane).length,
    nTiers: tierMembers.length,
    nLanes: laneMembers.length,
    members: getSubChartMembers(dataDimensions, { i_pane, ...subChart }),
    style: mergedStyle.content.referenceLines,
    dataLabelsTextStyle: mergedStyle.text.dataLabels,
    contentStyleMemo,
  });
  if (axes.kind === "value-and-value") {
    return buildValueAndValueSubCharts(
      rc,
      config,
      axes,
      geometry,
      itemDataDimensions,
      contentStyleMemo,
      referenceLineContext,
    );
  }

  const categoryAxis = measured.categoryAxis;
  if (
    config.chart.axes.kind !== "category-and-value" ||
    categoryAxis === undefined
  ) {
    throw new Error(
      "A category-and-value pane's sub-charts need its resolved content",
    );
  }
  const { tickPosition } = categoryAxisOf(config.chart.axes);
  const clearanceGroupOf = (subChart: { i_tier: number; i_lane: number }) =>
    axes.orientation === "horizontal" ? subChart.i_lane : subChart.i_tier;

  const maxClearanceFractionOfExtent = axes.orientation === "horizontal"
    ? axes.x.config.axisStyle.maxOverhangClearanceFractionOfExtent
    : axes.y.config.axisStyle.maxOverhangClearanceFractionOfExtent;
  // Both value axes map into one inset extent, so their first and last ticks
  // stand together, and each end keeps the wider of their labels there.
  const layoutTermOf = (
    subChart: Pick<SubChart, "i_tier" | "i_lane" | "axisSides">,
  ) =>
    axes.orientation === "horizontal"
      ? valueAxisLayoutTerm(
        mergedStyle.grid,
        { start: subChart.axisSides.left, end: subChart.axisSides.right },
        [axes.x, axes.secondX].flatMap((xAxis) =>
          xAxis === undefined
            ? []
            : [xValueAxisEndTickLabels(rc, xAxis, subChart.i_lane)]
        ),
      )
      : valueAxisLayoutTerm(
        mergedStyle.grid,
        { start: subChart.axisSides.bottom, end: subChart.axisSides.top },
        [axes.y, axes.secondY].flatMap((yAxis) =>
          yAxis === undefined
            ? []
            : [yValueAxisEndTickLabels(rc, yAxis, subChart.i_tier)]
        ),
      );

  const { layout } = categoryAxis;
  const ordinalAlongCategoryAxis = (
    subChart: Pick<SubChart, "tierOrdinal" | "laneOrdinal">,
  ) =>
    axes.orientation === "horizontal"
      ? subChart.tierOrdinal
      : subChart.laneOrdinal;
  const withValues = geometry.map((g, i_subChart) => {
    const unplaced = categoryAxis.subCharts[i_subChart];
    const ordinal = ordinalAlongCategoryAxis(g);
    const slots: SlotLayout = {
      axisStart: axes.orientation === "horizontal" ? g.rcd.y() : g.rcd.x(),
      clearance: layout.clearances[ordinal],
      nSlots: unplaced.nSlots,
      slotExtent: layout.slotExtent,
      tickPosition,
      strokeReserves: categoryAxis.slots.tiersOrLanes[ordinal].strokeReserves,
    };
    return { ...unplaced, rcd: g.rcd, axisSides: g.axisSides, slots };
  });

  const clearanceProblem = (
    subChart: (typeof withValues)[number],
    reaches: ValueAxisReachAtFraction[],
  ): ValueClearanceProblem => ({
    extent: valueAxisExtentOfRect(subChart.rcd, axes.orientation),
    from: layoutTermOf(subChart),
    reaches,
    maxFractionOfExtent: maxClearanceFractionOfExtent,
  });
  const firstAxis = axes.orientation === "vertical" ? axes.y : axes.x;
  const secondAxis = axes.orientation === "vertical"
    ? axes.secondY
    : axes.secondX;
  const beforeReferenceLines = solveValueClearances(
    withValues,
    clearanceGroupOf,
    (inGroup) =>
      clearanceProblem(
        inGroup[0],
        inGroup.flatMap((subChart) => valueReaches(subChart.content)),
      ),
  );
  const withContent = withValues.map((subChart) => {
    const mapping = (valueRange: ValueRange): ValueAxisMapping => ({
      subChartRcd: subChart.rcd,
      valueRange,
      valueClearance: beforeReferenceLines.clearanceOf(subChart),
      orientation: axes.orientation,
    });
    const lineRcd = categoryAndValueReferenceLineRcd(
      subChart,
      axes.x,
      mergedStyle.grid.gridLineStrokeWidth,
    );
    const content: SubChartContent = {
      ...subChart.content,
      resolvedReferenceLines: [
        ...resolveReferenceLines(rc, referenceLineContext(subChart), {
          valueAxis: "first",
          referenceLines: firstAxis.config.referenceLines,
          mapping: mapping(subChart.valueRange),
          lineRcd,
        }),
        ...(secondAxis === undefined || subChart.secondValueRange === undefined
          ? []
          : resolveReferenceLines(rc, referenceLineContext(subChart), {
            valueAxis: "second",
            referenceLines: secondAxis.config.referenceLines,
            mapping: mapping(subChart.secondValueRange),
            lineRcd,
          })),
      ],
    };
    return { ...subChart, content };
  });
  const solved = solveValueClearances(
    withContent,
    clearanceGroupOf,
    (inGroup) =>
      clearanceProblem(
        inGroup[0],
        inGroup.flatMap((subChart) => [
          ...valueReaches(subChart.content),
          ...referenceLineReaches(subChart.content.resolvedReferenceLines),
        ]),
      ),
  );
  const subCharts = withContent.map((subChart): CategoryAndValueSubChart => {
    const valueClearance = solved.clearanceOf(subChart);
    return {
      ...subChart,
      ...onNoRoomEnds(
        subChart,
        valueClearance,
        categoryAxis.slots.tiersOrLanes[ordinalAlongCategoryAxis(subChart)]
          .makesRoom,
        axes.orientation,
      ),
      valueClearance,
    };
  });
  return {
    subCharts,
    ...minValueClearanceSubChartExtents(
      axes.orientation,
      solved.minExtent,
    ),
    minCenterLabelSlotExtent: Math.max(
      0,
      ...subCharts.map((subChart) =>
        centerLabelSlotExtent(
          subChart,
          mergedStyle.content.bars,
          axes.orientation,
        )
      ),
    ),
  };
}

type ValueClearanceProblem = ValueClearanceParts & {
  extent: number;
  maxFractionOfExtent: number;
};

// How far a part anchored on a range reaches past the start of an extent
// under a clearance: 0 for one that stays inside it, lies off the range or
// draws nothing.
function pastStartOf(
  extent: number,
  clearance: OverhangClearance,
): (
  reach: AnchoredValueAxisReach | undefined,
  range: ValueRange,
) => number {
  return (reach, range) =>
    reach === undefined ? 0 : Math.max(
      0,
      ...reachAtFraction(reach, range).map((atFraction) =>
        reachPastStart(atFraction, extent, clearance)
      ),
    );
}

export type CategoryAndValueSubChart = Extract<
  SubChart,
  { kind: "category-and-value" }
>;

// The ends of a sub-chart that make no room, its value axis's start and each
// end of its category axis that makes none: each label that would stand past
// one moves off it, and the marks that reach past one are drawn there. The
// plot area is the sub-chart grown at each such end to hold the furthest of
// them.
function onNoRoomEnds(
  subChart: Omit<CategoryAndValueSubChart, "plotAreaRcd" | "valueClearance">,
  clearance: OverhangClearance,
  makesRoom: EndsMakingRoom,
  orientation: Orientation,
): Pick<CategoryAndValueSubChart, "plotAreaRcd" | "content"> {
  const valueStart = onValueAxisStart(subChart, clearance, orientation);
  const categoryEnds = onCategoryAxisEnds(
    subChart.slots,
    subChart.rcd,
    valueStart.content,
    makesRoom,
    orientation,
  );
  return {
    plotAreaRcd: growAtCategoryAxisEnds(
      growOnValueAxisStartSide(
        subChart.rcd,
        valueStart.marksPastStart,
        orientation,
      ),
      categoryEnds.marksPast,
      orientation,
    ),
    content: categoryEnds.content,
  };
}

// A value axis's start makes no room: each label that would stand past it
// moves off it, where the clearance holds it, and the marks that reach past
// it, a point's marker, a line's stroke, an error bar's cap and a reference
// line's stroke, are drawn there, the furthest `marksPastStart` past it.
function onValueAxisStart(
  subChart: Pick<CategoryAndValueSubChart, "rcd" | "content">,
  clearance: OverhangClearance,
  orientation: Orientation,
): { content: SubChartContent; marksPastStart: number } {
  const pastStart = pastStartOf(
    valueAxisExtentOfRect(subChart.rcd, orientation),
    clearance,
  );
  const { content } = subChart;
  const resolvedValues = content.resolvedValues.map((atSeries) =>
    atSeries.map((resolvedValue) =>
      resolvedValue?.label === undefined ||
        pastStart(resolvedValue.label, resolvedValue.info) === 0
        ? resolvedValue
        : { ...resolvedValue, label: dataLabelOffStart(resolvedValue.label) }
    )
  );
  const resolvedReferenceLines = content.resolvedReferenceLines.map((line) =>
    line.label === undefined || pastStart(line.label, line.info) === 0
      ? line
      : { ...line, label: referenceLineLabelOffStart(line.label) }
  );
  const marksPastStart = Math.max(
    0,
    ...content.resolvedValues.flat().flatMap((resolvedValue) =>
      resolvedValue === undefined
        ? []
        : [resolvedValue.markerReach, ...resolvedValue.strokeReaches].map((
          reach,
        ) => pastStart(reach, resolvedValue.info))
    ),
    ...content.resolvedReferenceLines.map((line) =>
      pastStart(line.strokeReach, line.info)
    ),
  );
  return {
    content: { ...content, resolvedValues, resolvedReferenceLines },
    marksPastStart,
  };
}

// Along the category axis an end makes no room where its tier or lane makes
// none: each data label and cascade arrow label whose box would stand past
// it, the sub-chart's edge there, moves off it (`dataLabelOffCategoryEnd`),
// and the marks that reach past it, a point's marker, an error bar and a
// line's stroke, are drawn there, the furthest `marksPast` past each end.
function onCategoryAxisEnds(
  slots: SlotLayout,
  rcd: RectCoordsDims,
  content: SubChartContent,
  makesRoom: EndsMakingRoom,
  orientation: Orientation,
): {
  content: SubChartContent;
  marksPast: Record<CategoryAxisEnd, number>;
} {
  const start = slots.axisStart;
  const end = start + catExtentOfRect(rcd, orientation);
  const pastOf = (
    reach: CategoryAxisReach,
  ): Record<CategoryAxisEnd, number> => {
    const place = slotCoord(slots, reach.position) +
      reach.offset * slots.slotExtent;
    return {
      start: makesRoom.start ? 0 : start - (place - reach.startExtent),
      end: makesRoom.end ? 0 : place + reach.endExtent - end,
    };
  };
  const movedOff = <
    T extends {
      categoryAxisReach: CategoryAxisReach;
      movedOffCategoryEnd?: CategoryAxisEnd;
    },
  >(label: T): T => {
    const past = pastOf(label.categoryAxisReach);
    return past.start > 0
      ? dataLabelOffCategoryEnd(label, "start")
      : past.end > 0
      ? dataLabelOffCategoryEnd(label, "end")
      : label;
  };
  const marksPast = content.resolvedValues.flat().flatMap((resolvedValue) =>
    resolvedValue?.markCategoryAxisReaches.map(pastOf) ?? []
  );
  return {
    content: {
      ...content,
      resolvedValues: content.resolvedValues.map((atSeries) =>
        atSeries.map((resolvedValue) =>
          resolvedValue?.label === undefined
            ? resolvedValue
            : { ...resolvedValue, label: movedOff(resolvedValue.label) }
        )
      ),
      resolvedCascadeArrows: content.resolvedCascadeArrows.map((arrow) =>
        arrow.label === undefined
          ? arrow
          : { ...arrow, label: movedOff(arrow.label) }
      ),
    },
    marksPast: {
      start: Math.max(0, ...marksPast.map((past) => past.start)),
      end: Math.max(0, ...marksPast.map((past) => past.end)),
    },
  };
}

// The x value axis is drawn once per lane and the y once per tier, so a
// clearance is shared by every sub-chart of its lane or its tier and solved
// over all their parts, then clamped by its axis block's fraction of the
// extent.
function solveValueClearances<T extends G, G>(
  subCharts: T[],
  groupOf: (subChart: G) => number,
  problemOf: (inGroup: T[]) => ValueClearanceProblem,
): { clearanceOf: (subChart: G) => OverhangClearance; minExtent: number } {
  const problems = new Map(
    [...Map.groupBy(subCharts, groupOf)].map((
      [group, inGroup],
    ) => [group, problemOf(inGroup)]),
  );
  const clearances = new Map(
    [...problems].map(([group, problem]) => [
      group,
      clampOverhangClearance(
        measureValueClearance(problem.extent, problem),
        problem.extent,
        problem.maxFractionOfExtent,
      ),
    ]),
  );
  return {
    clearanceOf: (subChart) => {
      const clearance = clearances.get(groupOf(subChart));
      assertNotUndefined(clearance, "A sub-chart's group has no clearance");
      return clearance;
    },
    minExtent: Math.max(
      0,
      ...[...problems.values()].map((problem) =>
        minValueClearanceExtent(problem, problem.maxFractionOfExtent)
      ),
    ),
  };
}

function minValueClearanceSubChartExtents(
  orientation: Orientation,
  minExtent: number,
): Pick<
  PaneSubCharts,
  "minValueClearanceSubChartHeight" | "minValueClearanceSubChartWidth"
> {
  return {
    minValueClearanceSubChartHeight: orientation === "vertical" ? minExtent : 0,
    minValueClearanceSubChartWidth: orientation === "horizontal"
      ? minExtent
      : 0,
  };
}

function buildPositionOrdinals(
  slotOrder: number[],
  nValues: number,
): (number | undefined)[] {
  const ordinals: (number | undefined)[] = Array.from(
    { length: nValues },
    () => undefined,
  );
  slotOrder.forEach((i_value, ordinal) => {
    ordinals[i_value] = ordinal;
  });
  return ordinals;
}

type ScatterSubChart = Extract<SubChart, { kind: "value-and-value" }>;

// Every sub-chart of a lane shares its x clearance and every one of a tier its
// y. Each end starts from what its axis draws there, placed by layout alone,
// and the end rises as far as the lane's or tier's points and reference
// lines and their labels reach.
function buildValueAndValueSubCharts<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  axes: Extract<MeasuredAxes, { kind: "value-and-value" }>,
  geometry: SubChartGeometry[],
  itemDataDimensions: ChartItemDataDimensions,
  contentStyleMemo: ContentStyleMemo,
  referenceLineContext: (
    subChart: { i_tier: number; i_lane: number },
  ) => ReferenceLineContext,
): PaneSubCharts {
  const i_pane = config.i_pane;
  const { mergedStyle } = config.chart;
  const xAndYValues = scatterValues(config);
  const xStyle = axes.x.config.axisStyle;
  const yStyle = axes.y.config.axisStyle;

  const withPoints = geometry.map((g) => {
    const xValueRange = getXValueAxisValueRange(axes.x, g.i_lane);
    const yValueRange = getValueAxisValueRange(axes.y, g.i_tier);
    return {
      ...g,
      xValueRange,
      yValueRange,
      content: resolveScatterSubChartContent(
        rc,
        { ...g, xValueRange, yValueRange },
        {
          xValues: xAndYValues.xValues[i_pane][g.i_tier][g.i_lane],
          yValues: xAndYValues.yValues[i_pane][g.i_tier][g.i_lane],
          itemDataDimensions,
          contentStyle: mergedStyle.content,
          dataLabelsTextStyle: mergedStyle.text.dataLabels,
          contentStyleMemo,
        },
      ),
    };
  });

  const xProblem = (
    inLane: (typeof withPoints)[number][],
    reaches: ValueAxisReachAtFraction[],
  ): ValueClearanceProblem => ({
    extent: inLane[0].rcd.w(),
    from: valueAxisLayoutTerm(
      mergedStyle.grid,
      { start: inLane[0].axisSides.left, end: inLane[0].axisSides.right },
      [xValueAxisEndTickLabels(rc, axes.x, inLane[0].i_lane)],
    ),
    reaches,
    maxFractionOfExtent: xStyle.maxOverhangClearanceFractionOfExtent,
  });
  const yProblem = (
    inTier: (typeof withPoints)[number][],
    reaches: ValueAxisReachAtFraction[],
  ): ValueClearanceProblem => ({
    extent: inTier[0].rcd.h(),
    from: valueAxisLayoutTerm(
      mergedStyle.grid,
      { start: inTier[0].axisSides.bottom, end: inTier[0].axisSides.top },
      [yValueAxisEndTickLabels(rc, axes.y, inTier[0].i_tier)],
    ),
    reaches,
    maxFractionOfExtent: yStyle.maxOverhangClearanceFractionOfExtent,
  });
  const laneOf = (subChart: { i_lane: number }) => subChart.i_lane;
  const tierOf = (subChart: { i_tier: number }) => subChart.i_tier;

  const xBeforeReferenceLines = solveValueClearances(
    withPoints,
    laneOf,
    (inLane) =>
      xProblem(
        inLane,
        inLane.flatMap((subChart) => scatterReaches(subChart, "x")),
      ),
  );
  const yBeforeReferenceLines = solveValueClearances(
    withPoints,
    tierOf,
    (inTier) =>
      yProblem(
        inTier,
        inTier.flatMap((subChart) => scatterReaches(subChart, "y")),
      ),
  );
  const resolveLinesOn = (
    subChart: (typeof withPoints)[number],
    valueAxis: "x" | "y",
    clearances: { x: OverhangClearance; y: OverhangClearance },
  ): ResolvedReferenceLine[] => {
    const placed = {
      ...subChart,
      xValueClearance: clearances.x,
      yValueClearance: clearances.y,
    };
    return resolveReferenceLines(rc, referenceLineContext(subChart), {
      valueAxis,
      referenceLines: axes[valueAxis].config.referenceLines,
      mapping: scatterValueAxisMappings(placed)[valueAxis],
      lineRcd: scatterReferenceLineRcds(
        placed,
        mergedStyle.grid.gridLineStrokeWidth,
      )[valueAxis],
    });
  };

  // A horizontal line's label wraps at its line's length, which the x
  // clearance cuts, so the y axis's lines are resolved once it settles. A
  // vertical line's label wraps and takes its side across its line alone, so
  // the x axis's lines wait on no y clearance.
  const withXLines = withPoints.map((subChart) => ({
    ...subChart,
    xLines: resolveLinesOn(subChart, "x", {
      x: xBeforeReferenceLines.clearanceOf(subChart),
      y: yBeforeReferenceLines.clearanceOf(subChart),
    }),
  }));
  const x = solveValueClearances(
    withXLines,
    laneOf,
    (inLane) =>
      xProblem(
        inLane,
        inLane.flatMap((subChart) => [
          ...scatterReaches(subChart, "x"),
          ...referenceLineReaches(subChart.xLines),
        ]),
      ),
  );
  const withContent = withXLines.map(({ xLines, ...subChart }) => {
    const content: ScatterSubChartContent = {
      ...subChart.content,
      resolvedReferenceLines: [
        ...xLines,
        ...resolveLinesOn(subChart, "y", {
          x: x.clearanceOf(subChart),
          y: yBeforeReferenceLines.clearanceOf(subChart),
        }),
      ],
    };
    return { ...subChart, content };
  });
  const y = solveValueClearances(
    withContent,
    tierOf,
    (inTier) =>
      yProblem(
        inTier,
        inTier.flatMap((subChart) => [
          ...scatterReaches(subChart, "y"),
          ...referenceLineReaches(
            subChart.content.resolvedReferenceLines.filter((line) =>
              line.valueAxis === "y"
            ),
          ),
        ]),
      ),
  );

  return {
    subCharts: withContent.map((subChart): ScatterSubChart =>
      onScatterStarts({
        ...subChart,
        kind: "value-and-value",
        xValueClearance: x.clearanceOf(subChart),
        yValueClearance: y.clearanceOf(subChart),
      })
    ),
    minValueClearanceSubChartHeight: y.minExtent,
    minValueClearanceSubChartWidth: x.minExtent,
    minCenterLabelSlotExtent: 0,
  };
}

// A scatter's left and bottom ends, its axes' starts, make no room: a
// reference line's label that would stand past one stands on the end side of
// its line, and the points' markers and the lines' strokes that reach past
// one are drawn there, the plot area, its sub-chart, grown at that end to
// hold the furthest. A point's label that would stand past one moves where
// it is drawn (`generateScatterPrimitives`).
function onScatterStarts(
  subChart: Omit<ScatterSubChart, "plotAreaRcd">,
): ScatterSubChart {
  const { rcd, content } = subChart;
  const pastStart = {
    x: pastStartOf(rcd.w(), subChart.xValueClearance),
    y: pastStartOf(rcd.h(), subChart.yValueClearance),
  };
  const range = { x: subChart.xValueRange, y: subChart.yValueRange };
  const axisOf = (line: { valueAxis: string }) =>
    line.valueAxis === "x" ? "x" : "y";
  const marksPastStart = (axis: "x" | "y") =>
    Math.max(
      0,
      ...content.resolvedScatterPoints.map((point) =>
        point.style.show
          ? pastStart[axis](
            {
              anchorValue: axis === "x" ? point.info.xValue : point.info.yValue,
              ...point.markerReach[axis],
            },
            range[axis],
          )
          : 0
      ),
      ...content.resolvedReferenceLines.map((line) =>
        axisOf(line) === axis
          ? pastStart[axis](line.strokeReach, range[axis])
          : 0
      ),
    );
  const pastLeft = marksPastStart("x");
  return {
    ...subChart,
    plotAreaRcd: new RectCoordsDims({
      x: rcd.x() - pastLeft,
      y: rcd.y(),
      w: rcd.w() + pastLeft,
      h: rcd.h() + marksPastStart("y"),
    }),
    content: {
      ...content,
      resolvedReferenceLines: content.resolvedReferenceLines.map((line) =>
        line.label === undefined ||
          pastStart[axisOf(line)](line.label, range[axisOf(line)]) === 0
          ? line
          : { ...line, label: referenceLineLabelOffStart(line.label) }
      ),
    },
  };
}

// A point's marker and its label, each where it stands on the axis.
function scatterReaches(
  subChart: Pick<ScatterSubChart, "xValueRange" | "yValueRange"> & {
    content: Pick<ScatterSubChartContent, "resolvedScatterPoints">;
  },
  axis: "x" | "y",
): ValueAxisReachAtFraction[] {
  const range = axis === "x" ? subChart.xValueRange : subChart.yValueRange;
  return subChart.content.resolvedScatterPoints.flatMap((point) => {
    if (!point.style.show) {
      return [];
    }
    const anchorValue = axis === "x" ? point.info.xValue : point.info.yValue;
    const label = point.label?.reach[axis];
    return [
      ...reachAtFraction({ anchorValue, ...point.markerReach[axis] }, range),
      ...(label === undefined ? [] : reachAtFraction({
        anchorValue,
        ...label,
        offStart: label.offStart && { anchorValue, ...label.offStart },
      }, range)),
    ];
  });
}

type ScatterValues = {
  xValues: ChartValues;
  yValues: ChartValues;
};

function isScatterValues(data: unknown): data is ScatterValues {
  return typeof data === "object" && data !== null && "xValues" in data &&
    "yValues" in data;
}

function scatterValues<TData>(
  config: MeasurePaneConfig<TData>,
): ScatterValues {
  const data = config.chart.transformedData;
  if (!isScatterValues(data)) {
    throw new Error(
      "A value-and-value chart's transformed data holds no xValues and yValues",
    );
  }
  return data;
}

// What an end of a value axis's range keeps inside the sub-chart for what
// the axis draws there, placed by layout alone: half its grid line, which its
// tick is as wide as, and half that end's own tick label along the axis, the widest of the
// axes that map into it. A flush end keeps nothing: the axis line standing
// there marks it in place of a grid line, and its tick and tick label stand
// on that line.
function valueAxisLayoutTerm(
  grid: MergedGridStyle,
  flush: { start: boolean; end: boolean },
  endTickLabels: OverhangClearance[],
): OverhangClearance {
  const halfStroke = grid.gridLineStrokeWidth / 2;
  const at = (end: "start" | "end") =>
    flush[end]
      ? 0
      : Math.max(halfStroke, ...endTickLabels.map((labels) => labels[end]));
  return { start: at("start"), end: at("end") };
}

// How far a value axis's first and last tick labels reach past their ticks
// along the axis: half of each, since a label is centred on its tick, and
// nothing where they are inset, aligned inward of their ticks.
function endTickLabels(
  rc: RenderContext,
  tickValues: number[],
  format: (value: number) => string,
  textStyle: TextInfoUnkeyed,
  alignment: "center" | "inset",
  extentAlongAxis: (mText: MeasuredText) => number,
): OverhangClearance {
  const halfOf = (value: number | undefined) =>
    value === undefined || alignment === "inset"
      ? 0
      : extentAlongAxis(rc.mText(format(value), textStyle, 9999)) / 2;
  return { start: halfOf(tickValues.at(0)), end: halfOf(tickValues.at(-1)) };
}

function yValueAxisEndTickLabels(
  rc: RenderContext,
  yAxis: Extract<MeasuredYAxis, { type: "value" }>,
  i_tier: number,
): OverhangClearance {
  const style = yAxis.config.axisStyle;
  return endTickLabels(
    rc,
    yAxis.info.yAxisTickValues[i_tier],
    yAxis.info.tickLabelFormatter,
    style.text.yValueAxisTickLabels,
    style.tickLabelAlignment,
    (mText) => mText.dims.h(),
  );
}

function xValueAxisEndTickLabels(
  rc: RenderContext,
  xAxis: Extract<MeasuredXAxis, { type: "value" }>,
  i_lane: number,
): OverhangClearance {
  const style = xAxis.config.axisStyle;
  const info = xAxis.info.xValueAxisHeightInfo;
  return endTickLabels(
    rc,
    info.xAxisTickValues[i_lane],
    info.tickLabelFormatter,
    style.text.xValueAxisTickLabels,
    style.tickLabelAlignment,
    (mText) => mText.dims.w(),
  );
}
