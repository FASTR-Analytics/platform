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
  type CategoryAxisSlots,
  computeSlotExtent,
  type SlotLayout,
} from "./_axes/slot_layout.ts";
import type { ValueAxisMapping } from "./_content/calculate_mapped_coordinates.ts";
import {
  type AnchoredValueAxisReach,
  dataLabelOnEndSide,
  referenceLineLabelOnEndSide,
  type ScatterSubChartContent,
  type SubChartContent,
} from "./_content/content_generation_types.ts";
import {
  type ContentStyleMemo,
  createContentStyleMemo,
} from "./_content/content_style_memo.ts";
import {
  type ReferenceLineContext,
  resolveReferenceLines,
} from "./_content/generate_reference_line_primitives.ts";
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
import type { ChartValueAxis, RenderContext } from "./deps.ts";
import {
  assertNotUndefined,
  getDimensionMembers,
  growRcd,
  RectCoordsDims,
} from "./deps.ts";
import type { ChartItemDataDimensions } from "./chart_items.ts";
import type { ChartValues } from "./common_data_transform.ts";
import type { SubChartOuterInsets } from "./dimension_helpers.ts";
import type {
  MeasuredAxes,
  MeasurePaneConfig,
  PaneTierOrLaneLayout,
} from "./measure_types.ts";
import { getSubChartMembers } from "./sub_chart_members.ts";
import {
  clampOverhangClearance,
  type OverhangClearance,
  type ValueRange,
} from "./types.ts";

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

// A pane's sub-charts, and the least sub-chart height and width at which each
// of its value axes' clearances holds every part within its clamp: 0 along a
// direction no value axis runs.
export type PaneSubCharts = {
  subCharts: SubChart[];
  minValueClearanceSubChartHeight: number;
  minValueClearanceSubChartWidth: number;
};

// A category-and-value sub-chart before it is placed: its place among the
// pane's tiers and lanes, its slot order and its value ranges, against which
// its content is resolved before its rect and its slots are known.
export type UnplacedSubChart = Omit<
  Extract<SubChart, { kind: "category-and-value" }>,
  "rcd" | "plotAreaRcd" | "slots" | "valueClearance" | "content"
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

// A pane's tiers or lanes laid out by their own slot counts, before their
// slot extent is known.
export type ProportionalTiersOrLanes = Pick<
  PaneTierOrLaneLayout,
  "tierOrLaneDimension" | "tierOrLaneIndices" | "visibleIndicators"
>;

type SubChartPlace = {
  i_tier: number;
  i_lane: number;
  tierOrdinal: number;
  laneOrdinal: number;
};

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

// Whether a category axis's ticks stand at its slots' centres: a text axis's
// by its tick position, a period axis's on a year axis whose ticks are not
// forced to the slots' edges.
export function categoryAxisTicksCentered(
  axes: Extract<ChartAxesConfig, { kind: "category-and-value" }>,
): boolean {
  return axes.orientation === "horizontal"
    ? axes.y.axisStyle.tickPosition === "center"
    : axes.x.type === "text"
    ? axes.x.axisStyle.tickPosition === "center"
    : axes.x.periodType === "year" && !axes.x.axisStyle.forceSideTicksWhenYear;
}

// Each sub-chart's content, resolved before its category axis is measured,
// since its labels decide the category clearance, which decides the slot
// extent the axis is measured at. `slotExtent` is the one the clearance
// leaves, at which a vertical bar's label wraps.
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
        gridLineStrokeWidth: mergedStyle.grid.gridLineStrokeWidth,
        contentStyleMemo: config.chart.contentStyleMemo ??
          createContentStyleMemo(),
      }),
    };
  });
}

// The reaches along the category axis of every data label and cascade arrow
// label a pane's sub-charts draw, by the tier or lane whose slots they stand
// in: a lane's on a vertical chart, whose category axis runs along its lanes,
// and a tier's on a horizontal one.
export function categoryAxisSlotsOf(
  subCharts: UnplacedSubChartWithContent[],
  orientation: Orientation,
): CategoryAxisSlots[] {
  return [
    ...Map.groupBy(
      subCharts,
      (subChart) =>
        orientation === "vertical"
          ? subChart.laneOrdinal
          : subChart.tierOrdinal,
    ).values(),
  ].map((inTierOrLane) => ({
    nSlots: inTierOrLane[0].nSlots,
    reaches: inTierOrLane.flatMap(({ content }) => [
      ...content.resolvedValues.flat().flatMap((resolvedValue) =>
        resolvedValue?.label === undefined
          ? []
          : [resolvedValue.label.categoryAxisReach]
      ),
      ...content.resolvedCascadeArrows.flatMap((arrow) =>
        arrow.label === undefined ? [] : [arrow.label.categoryAxisReach]
      ),
    ]),
  }));
}

// A sub-chart's plot area, the rect its marks are drawn within, clipped to
// it: the rect its grid paints, since an outer grid line is centred on the
// sub-chart's edge and a bar or an area drawn to an axis meets its line there.
// Past a value axis start that rests on the zero line it grows to hold the
// marks drawn over the axis line (`onRestingStart`).
export function subChartPlotArea(
  subChartRcd: RectCoordsDims,
  gridLineStrokeWidth: number,
): RectCoordsDims {
  return growRcd(subChartRcd, gridLineStrokeWidth / 2);
}

export function buildSubCharts<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  measured: {
    axes: MeasuredAxes;
    yAxisRcd: RectCoordsDims;
    subChartOuterInsets: SubChartOuterInsets;
    uniformSubChartHeight: number;
    uniformSubChartWidth: number;
    tierHeaderAndLabelGapHeight: number;
    tierOrLaneLayout?: PaneTierOrLaneLayout;
    categoryAxis?: {
      subCharts: UnplacedSubChartWithContent[];
      clearance: OverhangClearance;
    };
  },
  itemDataDimensions: ChartItemDataDimensions,
): PaneSubCharts {
  const i_pane = config.i_pane;
  const { mergedStyle, dataDimensions } = config.chart;
  const { axes, tierOrLaneLayout } = measured;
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

  const geometry: Extract<SubChart, { kind: "none" }>[] = [];
  let y = measured.yAxisRcd.y() + measured.subChartOuterInsets.top +
    measured.tierHeaderAndLabelGapHeight;
  tierIndices.forEach((i_tier, tierOrdinal) => {
    const h = tierLayout?.tierOrLaneExtents[tierOrdinal] ??
      measured.uniformSubChartHeight;
    let x = measured.yAxisRcd.rightX() + measured.subChartOuterInsets.left;
    laneIndices.forEach((i_lane, laneOrdinal) => {
      const w = laneLayout?.tierOrLaneExtents[laneOrdinal] ??
        measured.uniformSubChartWidth;
      const rcd = new RectCoordsDims({ x, y, w, h });
      geometry.push({
        kind: "none",
        i_pane,
        i_tier,
        i_lane,
        tierOrdinal,
        laneOrdinal,
        rcd,
        plotAreaRcd: subChartPlotArea(
          rcd,
          mergedStyle.grid.gridLineStrokeWidth,
        ),
      });
      x += w + mergedStyle.lanes.gapX;
    });
    y += h + mergedStyle.tiers.gapY + measured.tierHeaderAndLabelGapHeight;
  });

  if (axes.kind === "none") {
    return {
      subCharts: geometry,
      minValueClearanceSubChartHeight: 0,
      minValueClearanceSubChartWidth: 0,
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
    gridLineStrokeWidth: mergedStyle.grid.gridLineStrokeWidth,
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
  const gsw = mergedStyle.grid.gridLineStrokeWidth;
  const isCentered = categoryAxisTicksCentered(config.chart.axes);
  const clearanceGroupOf = (subChart: { i_tier: number; i_lane: number }) =>
    axes.orientation === "horizontal" ? subChart.i_lane : subChart.i_tier;

  // Both value axes map into one inset extent, so their first and last ticks
  // stand together: on x value axes, whose labels differ in width by their
  // formatters, the clearance takes the wider of their overhangs. Two y value
  // axes' labels share one text style, so they overhang alike.
  const overhang = axes.orientation === "horizontal"
    ? tickLabelOverhang(
      axes.x.config.axisStyle.tickLabelAlignment,
      Math.max(
        axes.x.info.xValueAxisHeightInfo.maxTickLabelW,
        axes.secondX?.info.xValueAxisHeightInfo.maxTickLabelW ?? 0,
      ) / 2,
      gsw,
    )
    : tickLabelOverhang(
      axes.y.config.axisStyle.tickLabelAlignment,
      axes.y.info.halfYAxisTickLabelH,
      gsw,
    );
  const maxClearanceFractionOfExtent = axes.orientation === "horizontal"
    ? axes.x.config.axisStyle.maxOverhangClearanceFractionOfExtent
    : axes.y.config.axisStyle.maxOverhangClearanceFractionOfExtent;
  const startClearanceOf = (i_tier: number, i_lane: number) =>
    axes.orientation === "horizontal"
      ? i_lane === 0
        ? absorbedStart(overhang, axes.y.info.widthIncludingYAxisStrokeWidth)
        : overhang
      : i_tier === tierMembers.length - 1
      ? absorbedStart(overhang, axes.x.info.xAxisRcd.h())
      : overhang;

  const clearance = categoryAxis.clearance;
  const withValues = geometry.map((g, i_subChart) => {
    const unplaced = categoryAxis.subCharts[i_subChart];
    return {
      ...unplaced,
      rcd: g.rcd,
      plotAreaRcd: g.plotAreaRcd,
      slots: {
        axisStart: axes.orientation === "horizontal" ? g.rcd.y() : g.rcd.x(),
        clearance,
        slotExtent: axes.orientation === "horizontal"
          ? computeSlotExtent(
            g.rcd.h() - clearance.start - clearance.end,
            unplaced.nSlots,
            isCentered,
            gsw,
          )
          : axes.x.info.slotExtent,
        centered: isCentered,
        gridLineStrokeWidth: gsw,
      },
    };
  });

  // The clearance is shared along a tier or a lane, so where one of its
  // sub-charts rests on its value axis's start, the start rests for each.
  const restingGroups = new Set(
    withValues.flatMap((subChart) =>
      subChart.content.restsOnValueAxisStart ? [clearanceGroupOf(subChart)] : []
    ),
  );
  const startRests = (subChart: { i_tier: number; i_lane: number }) =>
    restingGroups.has(clearanceGroupOf(subChart));
  const clearanceProblem = (
    subChart: (typeof withValues)[number],
    reaches: ValueAxisReachAtFraction[],
  ): ValueClearanceProblem => ({
    extent: valueAxisExtentOfRect(subChart.rcd, axes.orientation),
    from: {
      start: startClearanceOf(subChart.i_tier, subChart.i_lane),
      end: overhang,
    },
    reaches,
    startRests: startRests(subChart),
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
    const content: SubChartContent = {
      ...subChart.content,
      resolvedReferenceLines: [
        ...resolveReferenceLines(rc, referenceLineContext(subChart), {
          valueAxis: "first",
          referenceLines: firstAxis.config.referenceLines,
          mapping: mapping(subChart.valueRange),
        }),
        ...(secondAxis === undefined || subChart.secondValueRange === undefined
          ? []
          : resolveReferenceLines(rc, referenceLineContext(subChart), {
            valueAxis: "second",
            referenceLines: secondAxis.config.referenceLines,
            mapping: mapping(subChart.secondValueRange),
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
  return {
    subCharts: withContent.map((
      subChart,
    ): Extract<SubChart, { kind: "category-and-value" }> => {
      const valueClearance = solved.clearanceOf(subChart);
      return {
        ...subChart,
        ...(startRests(subChart)
          ? onRestingStart(subChart, valueClearance, axes.orientation, gsw)
          : {}),
        valueClearance,
      };
    }),
    ...minValueClearanceSubChartExtents(
      axes.orientation,
      solved.minExtent,
    ),
  };
}

type ValueClearanceProblem = ValueClearanceParts & {
  extent: number;
  maxFractionOfExtent: number;
};

// Where its start rests on the zero line, each label that would stand past
// that start stands on the end side of its value, where the clearance holds
// it, and the marks that reach past it, a point's marker, a line's stroke, an
// error bar's cap and a reference line's stroke, are drawn whole over the
// axis line, its plot area grown on that side to hold the furthest. The
// clearance holds a marker inside the sub-chart and a stroke inside the plot
// area, which takes half the grid line stroke past it.
function onRestingStart(
  subChart: Omit<
    Extract<SubChart, { kind: "category-and-value" }>,
    "valueClearance"
  >,
  clearance: OverhangClearance,
  orientation: Orientation,
  gridLineStrokeWidth: number,
): Pick<
  Extract<SubChart, { kind: "category-and-value" }>,
  "plotAreaRcd" | "content"
> {
  const extent = valueAxisExtentOfRect(subChart.rcd, orientation);
  const pastStart = (
    reach: AnchoredValueAxisReach | undefined,
    range: ValueRange,
  ) =>
    reach === undefined ? 0 : Math.max(
      0,
      ...reachAtFraction(reach, range).map((atFraction) =>
        reachPastStart(atFraction, extent, clearance)
      ),
    );
  const { content } = subChart;
  const resolvedValues = content.resolvedValues.map((atSeries) =>
    atSeries.map((resolvedValue) =>
      resolvedValue?.label === undefined ||
        pastStart(resolvedValue.label, resolvedValue.info) === 0
        ? resolvedValue
        : { ...resolvedValue, label: dataLabelOnEndSide(resolvedValue.label) }
    )
  );
  const resolvedReferenceLines = content.resolvedReferenceLines.map((line) =>
    line.label === undefined || pastStart(line.label, line.info) === 0
      ? line
      : { ...line, label: referenceLineLabelOnEndSide(line.label) }
  );
  const pastPlotArea = Math.max(
    0,
    ...content.resolvedValues.flat().flatMap((resolvedValue) =>
      resolvedValue === undefined ? [] : [
        pastStart(resolvedValue.markerReach, resolvedValue.info) -
        gridLineStrokeWidth / 2,
        ...resolvedValue.strokeReaches.map((reach) =>
          pastStart(reach, resolvedValue.info)
        ),
      ]
    ),
    ...content.resolvedReferenceLines.map((line) =>
      pastStart(line.strokeReach, line.info)
    ),
  );
  return {
    plotAreaRcd: growOnValueAxisStartSide(
      subChart.plotAreaRcd,
      pastPlotArea,
      orientation,
    ),
    content: { ...content, resolvedValues, resolvedReferenceLines },
  };
}

// The x value axis is drawn once per lane and the y once per tier, so a
// clearance is shared by every sub-chart of its lane or its tier and solved
// over all their parts, then clamped by its axis block's fraction of the
// extent.
function solveValueClearances<T>(
  subCharts: T[],
  groupOf: (subChart: T) => number,
  problemOf: (inGroup: T[]) => ValueClearanceProblem,
): { clearanceOf: (subChart: T) => OverhangClearance; minExtent: number } {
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
): Omit<PaneSubCharts, "subCharts"> {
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
// y. Each starts from its axis's tick label overhang, the start side absorbed
// by the adjacent axis at lane 0 and at the last tier, and rises as far as
// the lane's or tier's points and reference lines and their labels reach.
function buildValueAndValueSubCharts<TData>(
  rc: RenderContext,
  config: MeasurePaneConfig<TData>,
  axes: Extract<MeasuredAxes, { kind: "value-and-value" }>,
  geometry: Extract<SubChart, { kind: "none" }>[],
  itemDataDimensions: ChartItemDataDimensions,
  contentStyleMemo: ContentStyleMemo,
  referenceLineContext: (
    subChart: { i_tier: number; i_lane: number },
  ) => ReferenceLineContext,
): PaneSubCharts {
  const i_pane = config.i_pane;
  const { mergedStyle, dataDimensions } = config.chart;
  const gsw = mergedStyle.grid.gridLineStrokeWidth;
  const xAndYValues = scatterValues(config);
  const lastTier = getDimensionMembers(dataDimensions.tier).length - 1;
  const xStyle = axes.x.config.axisStyle;
  const yStyle = axes.y.config.axisStyle;
  const xOverhang = tickLabelOverhang(
    xStyle.tickLabelAlignment,
    axes.x.info.xValueAxisHeightInfo.maxTickLabelW / 2,
    gsw,
  );
  const yOverhang = tickLabelOverhang(
    yStyle.tickLabelAlignment,
    axes.y.info.halfYAxisTickLabelH,
    gsw,
  );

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
    from: {
      start: inLane[0].i_lane === 0
        ? absorbedStart(xOverhang, axes.y.info.widthIncludingYAxisStrokeWidth)
        : xOverhang,
      end: xOverhang,
    },
    reaches,
    startRests: false,
    maxFractionOfExtent: xStyle.maxOverhangClearanceFractionOfExtent,
  });
  const yProblem = (
    inTier: (typeof withPoints)[number][],
    reaches: ValueAxisReachAtFraction[],
  ): ValueClearanceProblem => ({
    extent: inTier[0].rcd.h(),
    from: {
      start: inTier[0].i_tier === lastTier
        ? absorbedStart(yOverhang, axes.x.info.xAxisRcd.h())
        : yOverhang,
      end: yOverhang,
    },
    reaches,
    startRests: false,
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
  const withContent = withPoints.map((subChart) => {
    const mappings = scatterValueAxisMappings({
      ...subChart,
      xValueClearance: xBeforeReferenceLines.clearanceOf(subChart),
      yValueClearance: yBeforeReferenceLines.clearanceOf(subChart),
    });
    const content: ScatterSubChartContent = {
      ...subChart.content,
      resolvedReferenceLines: [
        ...resolveReferenceLines(rc, referenceLineContext(subChart), {
          valueAxis: "x",
          referenceLines: axes.x.config.referenceLines,
          mapping: mappings.x,
        }),
        ...resolveReferenceLines(rc, referenceLineContext(subChart), {
          valueAxis: "y",
          referenceLines: axes.y.config.referenceLines,
          mapping: mappings.y,
        }),
      ],
    };
    return { ...subChart, content };
  });
  const linesOn = (
    subChart: (typeof withContent)[number],
    valueAxis: "x" | "y",
  ) =>
    referenceLineReaches(
      subChart.content.resolvedReferenceLines.filter((line) =>
        line.valueAxis === valueAxis
      ),
    );
  const x = solveValueClearances(
    withContent,
    laneOf,
    (inLane) =>
      xProblem(
        inLane,
        inLane.flatMap((subChart) => [
          ...scatterReaches(subChart, "x"),
          ...linesOn(subChart, "x"),
        ]),
      ),
  );
  const y = solveValueClearances(
    withContent,
    tierOf,
    (inTier) =>
      yProblem(
        inTier,
        inTier.flatMap((subChart) => [
          ...scatterReaches(subChart, "y"),
          ...linesOn(subChart, "y"),
        ]),
      ),
  );

  return {
    subCharts: withContent.map((subChart): ScatterSubChart => ({
      ...subChart,
      kind: "value-and-value",
      xValueClearance: x.clearanceOf(subChart),
      yValueClearance: y.clearanceOf(subChart),
    })),
    minValueClearanceSubChartHeight: y.minExtent,
    minValueClearanceSubChartWidth: x.minExtent,
  };
}

function scatterReaches(
  subChart: Pick<ScatterSubChart, "xValueRange" | "yValueRange"> & {
    content: Pick<ScatterSubChartContent, "resolvedScatterPoints">;
  },
  axis: "x" | "y",
): ValueAxisReachAtFraction[] {
  return subChart.content.resolvedScatterPoints.flatMap((point) =>
    point.style.show
      ? reachAtFraction(
        {
          anchorValue: axis === "x" ? point.info.xValue : point.info.yValue,
          ...(axis === "x" ? point.xReach : point.yReach),
        },
        axis === "x" ? subChart.xValueRange : subChart.yValueRange,
      )
      : []
  );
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

// A tick label is centred on its tick, so half of it overhangs its axis's
// end, less half a grid line stroke; an inset one overhangs nothing.
function tickLabelOverhang(
  alignment: "center" | "inset",
  halfTickLabelExtent: number,
  gridLineStrokeWidth: number,
): number {
  return alignment === "inset"
    ? 0
    : Math.max(0, halfTickLabelExtent - gridLineStrokeWidth / 2);
}

// The axis beside a start side takes as much of its overhang as it is deep.
function absorbedStart(overhang: number, adjacentAxisExtent: number): number {
  return Math.max(0, overhang - adjacentAxisExtent);
}
