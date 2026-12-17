// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  AlignV,
  CascadeArrowInfo,
  ChartConnectorInfo,
  ChartSeriesInfo,
  ChartValueInfo,
  DataLabelStyle,
  LabelHalo,
  MeasuredText,
  MergedContentStyle,
  RenderContext,
  TextInfoUnkeyed,
} from "../deps.ts";
import {
  assertNotUndefined,
  Coordinates,
  getDimensionMembers,
} from "../deps.ts";
import { isNear } from "../_axes/near_value.ts";
import type { CategoryAxisReach } from "../_axes/slot_layout.ts";
import type { ChartItemDataDimensions } from "../chart_items.ts";
import { buildLabelHalo } from "../label_halo.ts";
import type { UnplacedSubChart } from "../sub_charts.ts";
import type { ValueRange } from "../types.ts";
import {
  barCenterOffsetInSlotExtents,
  computeBarThicknesses,
} from "./bar_thickness.ts";
import {
  valueRangeOfAxis,
  zeroLineValue,
} from "./calculate_mapped_coordinates.ts";
import {
  type AnchoredValueAxisReach,
  type BarSpan,
  buildDataLabelTextStyle,
  categoryAxisReachOfBox,
  dataLabelBox,
  groupSeriesByValueAxis,
  placeSeriesOnValueAxes,
  pointMarkerCategoryAxisReach,
  pointMarkerReach,
  type ResolvedBarDataLabelPosition,
  type ResolvedCascadeArrow,
  type ResolvedChartConnector,
  type ResolvedDataLabel,
  type ResolvedSeries,
  type ResolvedValue,
  strokeReach,
  type SubChartContent,
  type ValueAxisReach,
  valueAxisReachOfBox,
} from "./content_generation_types.ts";
import {
  type ContentStyleMemo,
  infoKey,
  memoized,
} from "./content_style_memo.ts";
import { cascadeArrowLabelStandoff } from "./generate_cascade_arrow_primitives.ts";
import { lineSegments } from "./generate_line_primitives.ts";
import {
  pointLabelMirrorAlongCategoryAxis,
  pointLabelMirrorOffStart,
  pointLabelPlace,
} from "./generate_point_primitives.ts";
import {
  makeValueEndDataLabel,
  type Orientation,
  type ValueAxisSide,
} from "./orientation_helpers.ts";

type TextFormatter = MergedContentStyle["points"]["textFormatter"];

type PointLabelPosition = ReturnType<
  MergedContentStyle["points"]["getStyle"]
>["dataLabelPosition"];

type Stack = {
  stackTotal: number;
  topPositions: number[];
};

type ValueStyles = Pick<ResolvedValue, "info" | "point" | "bar"> & {
  value: number;
  barDrawn: boolean;
};

type DrawnBar = {
  info: ChartValueInfo;
  value: number;
  endSideEdgeValue: number;
  position: number;
};

// Where a label's mark stands along the category axis.
type MarkOnCategoryAxis = Pick<CategoryAxisReach, "position" | "offset">;

type BarEnds = {
  span: BarSpan;
  labelAnchorValue: number;
  labelSide: ValueAxisSide;
};

// A drawn value's place in its value axis's stack at its value index.
type SeriesStacking = {
  stack: Stack | undefined;
  barEnds: BarEnds;
};

type DataLabelClaim =
  & {
    dataLabel: DataLabelStyle;
    textFormatter: TextFormatter;
    offset: number;
    anchorValue: number;
    maxWidth: number;
  }
  & (
    | { owner: Exclude<ResolvedDataLabel["owner"], "bars"> }
    | (
      & { owner: "bars" }
      & Exclude<ResolvedBarDataLabelPosition, { position: "inside-end" }>
    )
  );

// A sub-chart's reference lines are resolved with its value clearance, since
// a label beside a vertical line wraps at the room its line's place leaves.
// `slotExtent` is the slot extent its category clearance leaves, at which a
// vertical bar's label wraps.
export function resolveSubChartContent(
  rc: RenderContext,
  subChart: UnplacedSubChart,
  p: {
    seriesValues: (number | undefined)[][];
    uncertaintyUbSeriesValues?: (number | undefined)[][];
    uncertaintyLbSeriesValues?: (number | undefined)[][];
    orientation: Orientation;
    slotExtent: number;
    itemDataDimensions: ChartItemDataDimensions;
    contentStyle: MergedContentStyle;
    dataLabelsTextStyle: TextInfoUnkeyed;
    contentStyleMemo: ContentStyleMemo;
  },
): Omit<SubChartContent, "resolvedReferenceLines"> {
  const memo = p.contentStyleMemo;
  const subChartKey = [subChart.i_pane, subChart.i_tier, subChart.i_lane];
  const valueInfoKey = (
    i_series: number,
    i_value: number,
    { valueMin, valueMax }: ValueRange,
  ) => infoKey(...subChartKey, i_series, i_value, valueMin, valueMax);
  const s = p.contentStyle;
  const stacking = s.bars.stacking;
  const dims = p.itemDataDimensions;
  const paneMembers = getDimensionMembers(dims.pane);
  const tierMembers = getDimensionMembers(dims.tier);
  const laneMembers = getDimensionMembers(dims.lane);
  const nSerieses = getDimensionMembers(dims.series).length;
  const hasBounds = p.uncertaintyUbSeriesValues !== undefined &&
    p.uncertaintyLbSeriesValues !== undefined;

  const drawnValues = Array.from(
    { length: subChart.nValues },
    (_, i_value) =>
      p.seriesValues.map((values) =>
        subChart.positionOrdinals[i_value] === undefined
          ? undefined
          : values[i_value]
      ),
  );
  const valueAxisGroups = groupSeriesByValueAxis(subChart.seriesValueAxes);
  const seriesPlaces = placeSeriesOnValueAxes(subChart.seriesValueAxes);

  const resolvedSeries = p.seriesValues.map(
    (_, i_series): ResolvedSeries =>
      memoized(memo.series, infoKey(...subChartKey, i_series), () => {
        const info: ChartSeriesInfo = {
          nSerieses,
          seriesValueArrays: p.seriesValues,
          i_pane: subChart.i_pane,
          nPanes: paneMembers.length,
          paneMember: paneMembers[subChart.i_pane],
          i_tier: subChart.i_tier,
          nTiers: tierMembers.length,
          tierMember: tierMembers[subChart.i_tier],
          i_lane: subChart.i_lane,
          nLanes: laneMembers.length,
          laneMember: laneMembers[subChart.i_lane],
          i_series,
          isFirstSeries: i_series === 0,
          isLastSeries: i_series === nSerieses - 1,
          seriesMember: dims.series?.members[i_series],
          valueAxis: subChart.seriesValueAxes[i_series],
          nValues: subChart.nValues,
        };
        const line = s.lines.getStyle(info);
        return {
          info,
          line,
          area: s.areas.getStyle(info),
          errorBand: line.show && hasBounds
            ? s.errorBands.getStyle(info)
            : undefined,
        };
      }),
  );

  const valueStyles = resolvedSeries.map((series, i_series) => {
    const valueRange = valueRangeOfAxis(
      subChart,
      subChart.seriesValueAxes[i_series],
    );
    const place = seriesPlaces[i_series];
    return drawnValues.map(
      (atValueIndex, i_value): ValueStyles | undefined => {
        const value = atValueIndex[i_series];
        if (value === undefined) {
          return undefined;
        }
        const styles = memoized(
          memo.values,
          valueInfoKey(i_series, i_value, valueRange),
          () => {
            const info: ChartValueInfo = {
              ...series.info,
              value,
              i_value,
              isFirstValue: i_value === subChart.slotOrder[0],
              isLastValue: i_value ===
                subChart.slotOrder[subChart.slotOrder.length - 1],
              valueMin: valueRange.valueMin,
              valueMax: valueRange.valueMax,
              indicatorMember: dims.indicator?.members[i_value],
            };
            return {
              info,
              point: s.points.getStyle(info),
              bar: s.bars.getStyle(info),
            };
          },
        );
        return {
          ...styles,
          value,
          barDrawn: isBarDrawn(
            styles.bar,
            stacking,
            atValueIndex,
            place.previous,
          ),
        };
      },
    );
  });

  // A series drawn as a line or as points takes no part of the bar group, so
  // a lone bar series stands on its slot's centre, where they stand.
  const barSeriesIndices = valueStyles.flatMap((atSeries, i_series) =>
    atSeries.some((styles) => styles?.barDrawn === true) ? [i_series] : []
  );
  const { barThickness } = computeBarThicknesses(
    p.slotExtent,
    barSeriesIndices.length,
    s.bars,
  );
  const barCenterOffsetOf = (i_series: number) =>
    barCenterOffsetInSlotExtents(
      barSeriesIndices.indexOf(i_series),
      barSeriesIndices.length,
      s.bars,
    );
  const slotCenterOf = (i_value: number) => {
    const ordinal = subChart.positionOrdinals[i_value];
    assertNotUndefined(ordinal, "A drawn value stands in no slot");
    return ordinal + 0.5;
  };

  const seriesStacking = drawnValues.map((atValueIndex, i_value) =>
    valueAxisGroups.reduce<SeriesStacking[]>((bySeries, group) => {
      const onAxis = group.seriesIndices.map((i_series) =>
        atValueIndex[i_series]
      );
      const stack = stacking === "none" ? undefined : resolveStack(
        onAxis,
        group.seriesIndices.map((i_series) =>
          valueStyles[i_series][i_value]?.barDrawn === true
        ),
        stacking,
      );
      const barEnds = resolveBarEnds(
        stacking,
        onAxis,
        valueRangeOfAxis(subChart, group.valueAxis),
      );
      group.seriesIndices.forEach((i_series, position) => {
        bySeries[i_series] = { stack, barEnds: barEnds[position] };
      });
      return bySeries;
    }, [])
  );

  const resolvedValues = valueStyles.map((atSeries, i_series) => {
    const series = resolvedSeries[i_series];
    const place = seriesPlaces[i_series];
    const lineReach = series.line.show
      ? strokeReach(series.line.strokeWidth)
      : undefined;
    const strokedByLine = lineReach === undefined
      ? new Set<number>()
      : lineStrokedValueIndices(
        subChart.slotOrder,
        (i_value) => drawnValues[i_value][i_series],
        s.lines.joinAcrossGaps,
      );
    return atSeries.map(
      (styles, i_value): ResolvedValue | undefined => {
        if (styles === undefined) {
          return undefined;
        }
        const { info, value, point, bar, barDrawn } = styles;
        const key = valueInfoKey(i_series, i_value, info);
        const { stack, barEnds } = seriesStacking[i_value][i_series];
        const stackInfo = stack === undefined ? undefined : {
          isTopOfStack: stack.topPositions.includes(place.position),
          stackTotal: stack.stackTotal,
          positionInStack: place.position,
        };
        const ub = p.uncertaintyUbSeriesValues?.[i_series]?.[i_value];
        const lb = p.uncertaintyLbSeriesValues?.[i_series]?.[i_value];
        const errorBar = ub !== undefined && lb !== undefined &&
            (barDrawn || point.show)
          ? memoized(memo.errorBars, key, () => s.errorBars.getStyle(info))
          : undefined;

        const claim: DataLabelClaim | undefined =
          point.show && point.dataLabel.show
            ? {
              owner: "points",
              dataLabel: point.dataLabel,
              textFormatter: s.points.textFormatter,
              offset: point.radius + point.dataLabel.offset,
              anchorValue: value,
              maxWidth: Number.POSITIVE_INFINITY,
            }
            : bar.show && bar.dataLabel.show
            ? barDrawn && claimsBarLabel(bar, stacking, stackInfo)
              ? barLabelClaim(
                bar,
                barEnds,
                s.bars.textFormatter,
                p.orientation,
                barThickness,
              )
              : undefined
            : series.line.show && series.line.dataLabel.show
            ? {
              owner: "lines",
              dataLabel: series.line.dataLabel,
              textFormatter: s.lines.textFormatter,
              offset: series.line.dataLabel.offset,
              anchorValue: value,
              maxWidth: Number.POSITIVE_INFINITY,
            }
            : undefined;

        const markerReach = point.show
          ? pointMarkerReach(point, p.orientation)
          : undefined;
        const capReach = errorBar?.show && errorBar.capWidthFractionOfMark > 0
          ? strokeReach(errorBar.strokeWidth)
          : undefined;
        const markOnCategoryAxis = (
          offset: number,
          reach:
            | Pick<CategoryAxisReach, "startExtent" | "endExtent">
            | undefined,
        ): CategoryAxisReach[] =>
          reach === undefined
            ? []
            : [{ position: slotCenterOf(i_value), offset, ...reach }];
        // An error bar stands on its bar where its bar is drawn, else on its
        // point, its caps as wide as that mark's fraction and its whisker
        // its stroke, each butt-ended.
        const errorBarAlongCategoryAxis = errorBar?.show
          ? Math.max(
            (barDrawn ? barThickness : 2 * point.radius) *
              errorBar.capWidthFractionOfMark / 2,
            errorBar.strokeWidth / 2,
          )
          : 0;
        return {
          info,
          point,
          bar,
          barSpan: barDrawn ? barEnds.span : undefined,
          stackInfo,
          errorBar,
          label: claim === undefined ? undefined : measureDataLabel(
            rc,
            claim,
            memoized(
              memo.labelTexts,
              key,
              () =>
                claim.textFormatter !== "none"
                  ? claim.textFormatter(info)
                  : String(value),
            ),
            point.dataLabelPosition,
            {
              position: slotCenterOf(i_value),
              offset: claim.owner === "bars" ? barCenterOffsetOf(i_series) : 0,
            },
            p,
          ),
          markerReach: markerReach === undefined
            ? undefined
            : { ...markerReach, anchorValue: value },
          strokeReaches: [
            ...anchoredAt(
              strokedByLine.has(i_value) ? lineReach : undefined,
              [value],
            ),
            ...anchoredAt(
              capReach,
              ub === undefined || lb === undefined ? [] : [ub, lb],
            ),
          ],
          markCategoryAxisReaches: [
            ...markOnCategoryAxis(
              0,
              point.show
                ? pointMarkerCategoryAxisReach(point, p.orientation)
                : undefined,
            ),
            ...markOnCategoryAxis(
              barDrawn ? barCenterOffsetOf(i_series) : 0,
              errorBarAlongCategoryAxis > 0
                ? {
                  startExtent: errorBarAlongCategoryAxis,
                  endExtent: errorBarAlongCategoryAxis,
                }
                : undefined,
            ),
            ...markOnCategoryAxis(
              0,
              strokedByLine.has(i_value) ? lineReach : undefined,
            ),
          ],
        };
      },
    );
  });

  const resolvedConnectors = drawnValues.flatMap((atValueIndex, i_value) =>
    valueAxisGroups.flatMap((group): ResolvedChartConnector[] => {
      const endpoints = connectorEndpoints(
        group.seriesIndices.map((i_series) => atValueIndex[i_series]),
        s.connectors.joinAcrossGaps,
      ).map(({ position, value }) => ({
        i_series: group.seriesIndices[position],
        value,
      }));
      const first = endpoints.length < 2
        ? undefined
        : resolvedValues[endpoints[0].i_series][i_value]?.info;
      if (first === undefined) {
        return [];
      }
      const connector = memoized(
        memo.connectors,
        infoKey(
          ...subChartKey,
          group.valueAxis,
          i_value,
          first.valueMin,
          first.valueMax,
        ),
        (): ResolvedChartConnector => {
          const info: ChartConnectorInfo = {
            valueAxis: group.valueAxis,
            i_value: first.i_value,
            isFirstValue: first.isFirstValue,
            isLastValue: first.isLastValue,
            valueMin: first.valueMin,
            valueMax: first.valueMax,
            nValues: first.nValues,
            nSerieses: first.nSerieses,
            seriesValueArrays: first.seriesValueArrays,
            i_pane: first.i_pane,
            nPanes: first.nPanes,
            paneMember: first.paneMember,
            i_tier: first.i_tier,
            nTiers: first.nTiers,
            tierMember: first.tierMember,
            i_lane: first.i_lane,
            nLanes: first.nLanes,
            laneMember: first.laneMember,
            seriesIndices: endpoints.map((endpoint) => endpoint.i_series),
            seriesMembers: endpoints.map((endpoint) =>
              resolvedSeries[endpoint.i_series].info.seriesMember
            ),
            values: endpoints.map((endpoint) => endpoint.value),
          };
          return { info, style: s.connectors.getStyle(info) };
        },
      );
      return connector.style.show ? [connector] : [];
    })
  );

  const resolvedCascadeArrows = p.orientation === "vertical"
    ? resolvedValues.flatMap((atSeries, i_series) =>
      resolveCascadeArrows(
        rc,
        subChart.slotOrder.flatMap((i_value): DrawnBar[] => {
          const resolvedValue = atSeries[i_value];
          const value = drawnValues[i_value][i_series];
          const span = resolvedValue?.barSpan;
          return resolvedValue === undefined || value === undefined ||
              span === undefined
            ? []
            : [{
              info: resolvedValue.info,
              value,
              endSideEdgeValue: Math.max(span.from, span.to),
              position: slotCenterOf(i_value),
            }];
        }),
        s.cascadeArrows,
        barCenterOffsetOf(i_series),
        (i_arrow, { valueMin, valueMax }) =>
          infoKey(...subChartKey, i_series, i_arrow, valueMin, valueMax),
        memo,
      )
    )
    : [];

  return {
    resolvedSeries,
    resolvedValues,
    barSeriesIndices,
    resolvedConnectors,
    resolvedCascadeArrows,
  };
}

// Under diff bars, a bar after its value axis's first series needs the
// previous series of its axis to have a drawn value.
function isBarDrawn(
  bar: ResolvedValue["bar"],
  stacking: MergedContentStyle["bars"]["stacking"],
  atValueIndex: (number | undefined)[],
  previousOnAxis: number | undefined,
): boolean {
  return bar.show === true &&
    (stacking !== "diff" || previousOnAxis === undefined ||
      atValueIndex[previousOnAxis] !== undefined);
}

// A bar's label stands where no other bar does. Under stacked bars a bar's
// centre is its own and its value end is clear only at the top of its stack;
// imposed and diff bars overlay one another, so only a top is clear of the
// bars drawn over it.
function claimsBarLabel(
  bar: ResolvedValue["bar"],
  stacking: MergedContentStyle["bars"]["stacking"],
  stackInfo: ResolvedValue["stackInfo"],
): boolean {
  return stackInfo === undefined || stackInfo.isTopOfStack ||
    (stacking === "stacked" && bar.dataLabelPosition === "center");
}

// On a vertical chart a label wraps at its bar's thickness, and a centre
// label's halo stands inside that thickness too. Its text is centred on the
// bar, so its halo's wider side reaches out on both.
function barLabelClaim(
  bar: ResolvedValue["bar"],
  barEnds: BarEnds,
  textFormatter: TextFormatter,
  orientation: Orientation,
  barThickness: number,
): DataLabelClaim {
  const dataLabel = bar.dataLabel;
  const claimed = {
    owner: "bars" as const,
    dataLabel,
    textFormatter,
    offset: dataLabel.offset,
  };
  if (bar.dataLabelPosition === "center") {
    const halo = buildLabelHalo(dataLabel);
    const haloAcross = halo === undefined
      ? 0
      : 2 * Math.max(halo.padding.pl(), halo.padding.pr()) +
        (halo.borderWidth ?? 0);
    return {
      ...claimed,
      position: "center",
      anchorValue: (barEnds.span.from + barEnds.span.to) / 2,
      maxWidth: orientation === "horizontal"
        ? Number.POSITIVE_INFINITY
        : Math.max(0, barThickness - haloAcross),
    };
  }
  return {
    ...claimed,
    position: "outside-end",
    anchorValue: barEnds.labelAnchorValue,
    side: barEnds.labelSide,
    maxWidth: orientation === "horizontal"
      ? Number.POSITIVE_INFINITY
      : barThickness,
  };
}

// An arrow's label stands midway between its two bars, each off its slot's
// centre by its series' place in the bar group.
function resolveCascadeArrows(
  rc: RenderContext,
  bars: DrawnBar[],
  cascadeArrows: MergedContentStyle["cascadeArrows"],
  barCenterOffset: number,
  keyOf: (i_arrow: number, drawnRange: ValueRange) => string,
  memo: ContentStyleMemo,
): ResolvedCascadeArrow[] {
  const pairs = bars.slice(1).map((to, i) => ({ from: bars[i], to }));
  const nArrows = pairs.length;
  const i_biggestDropoff = pairs.reduce(
    (biggest, { from, to }, i_arrow) => {
      const dropoff = from.value - to.value;
      return from.value !== 0 && dropoff > biggest.dropoff
        ? { i_arrow, dropoff }
        : biggest;
    },
    { i_arrow: -1, dropoff: 0 },
  ).i_arrow;
  return pairs.flatMap(({ from, to }, i_arrow): ResolvedCascadeArrow[] => {
    if (from.value === 0) {
      return [];
    }
    const { info, style, text } = memoized(
      memo.cascadeArrows,
      keyOf(i_arrow, from.info),
      () => {
        const absDropoff = from.value - to.value;
        const info: CascadeArrowInfo = {
          ...from.info,
          i_arrow,
          nArrows,
          isFirstArrow: i_arrow === 0,
          isLastArrow: i_arrow === nArrows - 1,
          fromValue: from.value,
          toValue: to.value,
          absDropoff,
          relDropoff: absDropoff / from.value,
          relRetention: to.value / from.value,
          isBiggestDropoff: i_arrow === i_biggestDropoff,
        };
        const style = cascadeArrows.getStyle(info);
        return {
          info,
          style,
          text: !style.show || !style.dataLabel.show
            ? ""
            : cascadeArrows.textFormatter !== "none"
            ? cascadeArrows.textFormatter(info)
            : String(info.relRetention),
        };
      },
    );
    if (!style.show) {
      return [];
    }
    return [{
      info,
      style,
      from: from.info,
      to: to.info,
      label: text === "" ? undefined : measureCascadeArrowLabel(
        rc,
        text,
        style,
        cascadeArrows.text.labels,
        Math.max(from.endSideEdgeValue, to.endSideEdgeValue),
        {
          position: (from.position + to.position) / 2,
          offset: barCenterOffset,
        },
      ),
    }];
  });
}

function measureCascadeArrowLabel(
  rc: RenderContext,
  text: string,
  style: ResolvedCascadeArrow["style"],
  labelsTextStyle: TextInfoUnkeyed,
  anchorValue: number,
  mark: MarkOnCategoryAxis,
): NonNullable<ResolvedCascadeArrow["label"]> {
  const dl = style.dataLabel;
  const mText = rc.mText(
    text,
    buildDataLabelTextStyle(labelsTextStyle, dl),
    Number.POSITIVE_INFINITY,
  );
  const halo = buildLabelHalo(dl);
  const box = dataLabelBox({ mText, halo }, {
    position: ANCHOR,
    alignH: "center",
    alignV: "top",
  });
  return {
    mText,
    halo,
    anchorValue,
    categoryAxisReach: {
      ...mark,
      ...categoryAxisReachOfBox(box, ANCHOR, "vertical"),
      offEnd: "slide",
    },
    startExtent: 0,
    endExtent: cascadeArrowLabelStandoff(mText, style) +
      (halo === undefined
        ? 0
        : halo.padding.pt() + (halo.borderWidth ?? 0) / 2),
  };
}

// onAxis holds the values of one value axis's series at a value index, and
// drawn whether each one's bar is drawn, by position among those series.
// Stacked and imposed bars stand from the zero line, so each side of it has
// an outermost bar, whose value end holds a label; diff bars chain from the
// previous series and have one. A value whose bar is not drawn has no end to
// hold one, so it is never a top.
function resolveStack(
  onAxis: (number | undefined)[],
  drawn: boolean[],
  stacking: "stacked" | "imposed" | "diff",
): Stack {
  const lastDrawn = (onSide: (value: number) => boolean) =>
    onAxis.findLastIndex((value, position) =>
      value !== undefined && drawn[position] && onSide(value)
    );
  const tops = stacking === "diff"
    ? [lastDrawn(() => true)]
    : [lastDrawn((value) => value >= 0), lastDrawn((value) => value < 0)];
  return {
    stackTotal: stacking === "stacked" ? sumOfDefined(onAxis) : Math.max(
      ...onAxis.filter((value): value is number => value !== undefined),
    ),
    topPositions: tops.filter((position) => position !== -1),
  };
}

// An entry where the series has no drawn value is never read. Where zero lies
// off the axis, a bar's end beyond the zero line toward zero stands at it. An
// end near the zero line stands on it, since tick values and running sums
// carry noise (an axis ending at the tick -0.19999999999999996 under a stack
// bottom of -0.2) that would otherwise stand a bar's end off the zero line by
// that noise.
function resolveBarEnds(
  stacking: MergedContentStyle["bars"]["stacking"],
  atValueIndex: (number | undefined)[],
  valueRange: ValueRange,
): BarEnds[] {
  const zeroLine = zeroLineValue(valueRange);
  const cutAtZeroLine = (value: number): number =>
    isNear(value, zeroLine, valueRange)
      ? zeroLine
      : valueRange.valueMin > 0
      ? Math.max(value, zeroLine)
      : valueRange.valueMax < 0
      ? Math.min(value, zeroLine)
      : value;
  let positiveTop = 0;
  let negativeTop = 0;
  return atValueIndex.map((value, i_series): BarEnds => {
    const own = value ?? 0;
    const stackBottom = own < 0 ? negativeTop : positiveTop;
    const stackTop = stackBottom + own;
    if (own < 0) {
      negativeTop = stackTop;
    } else {
      positiveTop = stackTop;
    }
    const previous = i_series > 0 ? atValueIndex[i_series - 1] : undefined;
    if (stacking === "diff" && previous !== undefined) {
      const span = { from: cutAtZeroLine(previous), to: cutAtZeroLine(own) };
      return {
        span,
        labelAnchorValue: Math.max(span.from, span.to),
        labelSide: "end",
      };
    }
    const span = {
      from: cutAtZeroLine(stacking === "stacked" ? stackBottom : 0),
      to: cutAtZeroLine(stacking === "stacked" ? stackTop : own),
    };
    return {
      span,
      labelAnchorValue: span.to,
      labelSide: span.to < span.from ? "start" : "end",
    };
  });
}

function sumOfDefined(values: (number | undefined)[]): number {
  return values.reduce<number>(
    (total, value) => value === undefined ? total : total + value,
    0,
  );
}

function measureDataLabel(
  rc: RenderContext,
  claim: DataLabelClaim,
  text: string,
  pointLabelPosition: PointLabelPosition,
  mark: MarkOnCategoryAxis,
  p: { orientation: Orientation; dataLabelsTextStyle: TextInfoUnkeyed },
): ResolvedDataLabel | undefined {
  const halo = buildLabelHalo(claim.dataLabel);
  if (!text.trim() && halo === undefined) {
    return undefined;
  }
  const measured = {
    mText: rc.mText(
      text,
      buildDataLabelTextStyle(p.dataLabelsTextStyle, claim.dataLabel),
      claim.maxWidth,
    ),
    halo,
    offset: claim.offset,
    anchorValue: claim.anchorValue,
  };
  if (claim.owner === "bars") {
    return claim.position === "center"
      ? {
        ...measured,
        owner: "bars",
        position: "center",
        startExtent: 0,
        endExtent: 0,
        categoryAxisReach: { ...mark, startExtent: 0, endExtent: 0 },
      }
      : {
        ...measured,
        owner: "bars",
        position: "outside-end",
        side: claim.side,
        // Inside its bar, a label moved off the start reaches nothing the
        // clearance holds: its bar holds it.
        offStart: claim.side === "start"
          ? { anchorValue: claim.anchorValue, startExtent: 0, endExtent: 0 }
          : undefined,
        ...labelReach(
          measured,
          makeValueEndDataLabel(measured, ANCHOR, claim.side, p.orientation),
          mark,
          p.orientation,
        ),
      };
  }
  if (claim.owner === "lines") {
    return {
      ...measured,
      owner: "lines",
      ...labelReach(
        measured,
        makeValueEndDataLabel(measured, ANCHOR, "end", p.orientation),
        mark,
        p.orientation,
      ),
    };
  }
  const categoryMirror = pointLabelMirrorAlongCategoryAxis(
    pointLabelPosition,
    p.orientation,
  );
  const reach = labelReach(
    measured,
    pointLabelPlace(ANCHOR, pointLabelPosition, claim.offset),
    mark,
    p.orientation,
    categoryMirror === undefined ? "slide" : categoryAxisReachOfBox(
      dataLabelBox(
        measured,
        pointLabelPlace(ANCHOR, categoryMirror, claim.offset),
      ),
      ANCHOR,
      p.orientation,
    ),
  );
  const mirror = pointLabelMirrorOffStart(pointLabelPosition, p.orientation);
  return {
    ...measured,
    owner: "points",
    movedOffStart: false,
    // Slid to the sub-chart's edge, a label centred on its value reaches no
    // further past it toward the end than its whole box, so that box holds it
    // wherever it slides, and moving it needs no less of the end than it did.
    offStart: reach.startExtent <= 0 ? undefined : mirror === undefined
      ? {
        anchorValue: claim.anchorValue,
        startExtent: 0,
        endExtent: reach.startExtent + reach.endExtent,
      }
      : {
        anchorValue: claim.anchorValue,
        ...valueAxisReachOfBox(
          dataLabelBox(
            measured,
            pointLabelPlace(ANCHOR, mirror, claim.offset),
          ),
          ANCHOR,
          p.orientation,
        ),
      },
    ...reach,
  };
}

const ANCHOR = new Coordinates([0, 0]);

// A label's box as the draw places it about its anchor, and how it moves off
// an end of the category axis that makes no room it would stand past,
// `offEnd`: centred on its mark along that axis, as all but a point's label
// beside its point are, it slides to the sub-chart's edge.
function labelReach(
  label: { mText: MeasuredText; halo?: LabelHalo },
  place: { position: Coordinates; alignH: AlignH; alignV: AlignV },
  mark: MarkOnCategoryAxis,
  orientation: Orientation,
  offEnd: CategoryAxisReach["offEnd"] = "slide",
): ValueAxisReach & { categoryAxisReach: CategoryAxisReach } {
  const box = dataLabelBox(label, place);
  return {
    ...valueAxisReachOfBox(box, ANCHOR, orientation),
    categoryAxisReach: {
      ...mark,
      ...categoryAxisReachOfBox(box, ANCHOR, orientation),
      offEnd,
    },
  };
}

// A line strokes nothing through a segment of one value.
function lineStrokedValueIndices(
  slotOrder: number[],
  drawnAt: (i_value: number) => number | undefined,
  joinAcrossGaps: boolean,
): Set<number> {
  return new Set(
    lineSegments(slotOrder, drawnAt, joinAcrossGaps)
      .filter((segment) => segment.length > 1)
      .flatMap((segment) => segment.map(({ i_value }) => i_value)),
  );
}

function anchoredAt(
  reach: ValueAxisReach | undefined,
  anchorValues: number[],
): AnchoredValueAxisReach[] {
  return reach === undefined
    ? []
    : anchorValues.map((anchorValue) => ({ ...reach, anchorValue }));
}

// The endpoints of one value axis's connector, each at its position among
// that axis's series.
function connectorEndpoints(
  onAxis: (number | undefined)[],
  joinAcrossGaps: boolean,
): { position: number; value: number }[] {
  const firstPosition = onAxis.findIndex((value) => value !== undefined);
  const gapPosition = joinAcrossGaps ? -1 : onAxis.findIndex(
    (value, position) => position > firstPosition && value === undefined,
  );
  return onAxis
    .slice(0, gapPosition === -1 ? undefined : gapPosition)
    .flatMap((value, position) =>
      value === undefined ? [] : [{ position, value }]
    );
}
