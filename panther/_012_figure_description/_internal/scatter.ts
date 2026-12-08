// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartValueAxisLimits,
  CustomFigureStyle,
  type DataDimension,
  type DimensionMember,
  getDimensionMembers,
  getScatterDataTransformed,
  getSubChartMembers,
  namesSubChart,
  type PrimitiveItem,
  type ScatterDataTransformed,
  type ScatterInputs,
  type ScatterPointInfo,
  type SubChartMembers,
} from "../deps.ts";
import {
  annotationSentences,
  type DescriptionParts,
  dimensionSentence,
  figureTextSentences,
  type GroupCarrier,
  inDrawnOrder,
  itemOf,
  legendSentences,
  nameOf,
  present,
  whereOf,
} from "./common.ts";
import { noteSentences } from "./chart.ts";
import {
  ALT_KIND,
  ALT_POINTS,
  ALT_SHOWS,
  AXIS_LABEL,
  type AxisEnds,
  type DimensionStatement,
  type How,
  KIND,
  type Lead,
  POINT_LIST,
  POINT_STATED,
  POINT_SUMMARY,
  type PointPhrase,
  REFERENCE_LINE,
} from "./figure_words.ts";
import { say } from "./language.ts";
import {
  axisWriter,
  isAlwaysStated,
  isListed,
  isSummarised,
  rankOf,
  type ResolvedOptions,
  same,
} from "./values.ts";

type ScatterPlace = {
  i_pane: number;
  i_tier: number;
  i_lane: number;
  labels: string[];
  members: SubChartMembers;
};

type Point = {
  item: PrimitiveItem;
  i_indicator: number;
  x: number;
  y: number;
  phrase: PointPhrase;
  // The point named with its colour and its chart, for a sentence that names
  // points from every chart.
  fullName: string;
};

type PointGroup = { place: ScatterPlace; i_series: number; points: Point[] };

function placesOf(data: ScatterDataTransformed): ScatterPlace[] {
  return getDimensionMembers(data.pane).flatMap((_, i_pane) =>
    getDimensionMembers(data.tier).flatMap((_, i_tier) =>
      getDimensionMembers(data.lane).map((_, i_lane) => {
        const members = getSubChartMembers(data, { i_pane, i_tier, i_lane });
        return {
          i_pane,
          i_tier,
          i_lane,
          labels: [
            members.paneMember?.label,
            members.tierMember?.label,
            members.laneMember?.label,
          ].filter((l): l is string => l !== undefined),
          members,
        };
      })
    )
  );
}

function scatterOf(inputs: ScatterInputs) {
  const style = new CustomFigureStyle(inputs.style).getMergedScatterStyle();
  const data = getScatterDataTransformed(inputs.data);
  const writeX = axisWriter(style.xValueAxis.tickLabelFormatter);
  const writeY = axisWriter(style.yValueAxis.tickLabelFormatter);
  const places = placesOf(data);
  const nIndicators = getDimensionMembers(data.indicator).length;
  const groups = places.flatMap((place) =>
    getDimensionMembers(data.series).map((series, i_series): PointGroup => {
      const { i_pane, i_tier, i_lane } = place;
      const points = getDimensionMembers(data.indicator).flatMap(
        (indicator, i): Point[] => {
          const x = data.xValues[i_pane][i_tier][i_lane][i_series]?.[i];
          const y = data.yValues[i_pane][i_tier][i_lane][i_series]?.[i];
          if (x === undefined || y === undefined) {
            return [];
          }
          return [{
            item: itemOf([
              [data.pane?.name, place.members.paneMember?.id],
              [data.tier?.name, place.members.tierMember?.id],
              [data.lane?.name, place.members.laneMember?.id],
              [data.series?.name, series?.id],
              [data.indicator?.name, indicator?.id],
            ]),
            i_indicator: i,
            x,
            y,
            phrase: {
              name: indicator?.label ?? "",
              x: writeX(x),
              y: writeY(y),
            },
            fullName: nameOf([
              indicator?.label,
              series?.label,
              ...place.labels,
            ]),
          }];
        },
      );
      return { place, i_series, points };
    })
  );
  return { style, data, places, groups, nIndicators, writeX, writeY };
}

function withRanks(points: Point[], options: ResolvedOptions): Point[] {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return points.map((p) =>
    isAlwaysStated(p.item, options)
      ? {
        ...p,
        phrase: {
          ...p.phrase,
          rank: {
            across: rankOf(p.x, xs),
            up: rankOf(p.y, ys),
            of: points.length,
          },
        },
      }
      : p
  );
}

function endsOf(
  points: readonly Point[],
  along: "x" | "y",
  name: (p: Point) => string,
): AxisEnds {
  const sorted = [...points].sort((a, b) => a[along] - b[along]);
  const end = (p: Point) => ({
    value: along === "x" ? p.phrase.x : p.phrase.y,
    name: name(p),
  });
  return { min: end(sorted[0]), max: end(sorted[sorted.length - 1]) };
}

function leadOf(data: ScatterDataTransformed, group: PointGroup): Lead {
  return {
    ...(group.place.labels.length === 0
      ? {}
      : { place: { kind: "chart", labels: group.place.labels } }),
    ...(data.series === undefined
      ? {}
      : { series: data.series.members[group.i_series].label }),
  };
}

function rangeOf(
  limits: ChartValueAxisLimits,
  i_pane: number,
): { valueMin: number; valueMax: number } {
  return limits.paneLimits[i_pane] ?? { valueMin: 0, valueMax: 0 };
}

function carriersOf(scatter: ReturnType<typeof scatterOf>): GroupCarrier[] {
  const { style, data, groups, nIndicators } = scatter;
  return groups.flatMap(({ place, i_series, points }) => {
    const { i_pane, i_tier, i_lane } = place;
    const x = rangeOf(data.xValueAxisLimits, i_pane);
    const y = rangeOf(data.yValueAxisLimits, i_pane);
    const nSerieses = getDimensionMembers(data.series).length;
    return points.flatMap((point) => {
      const i = point.i_indicator;
      const info: ScatterPointInfo = {
        i_series,
        isFirstSeries: i_series === 0,
        isLastSeries: i_series === nSerieses - 1,
        seriesMember: data.series?.members[i_series],
        valueAxis: undefined,
        nSerieses,
        seriesValueArrays: [],
        nValues: nIndicators,
        i_pane,
        nPanes: getDimensionMembers(data.pane).length,
        paneMember: place.members.paneMember,
        i_tier,
        nTiers: getDimensionMembers(data.tier).length,
        tierMember: place.members.tierMember,
        i_lane,
        nLanes: getDimensionMembers(data.lane).length,
        laneMember: place.members.laneMember,
        xValue: point.x,
        yValue: point.y,
        xValueMin: x.valueMin,
        xValueMax: x.valueMax,
        yValueMin: y.valueMin,
        yValueMax: y.valueMax,
        seriesXValueArrays: data.xValues[i_pane][i_tier][i_lane],
        seriesYValueArrays: data.yValues[i_pane][i_tier][i_lane],
        i_indicator: i,
        nIndicators,
        indicatorMember: data.indicator?.members[i],
      };
      const pointStyle = style.content.scatterPoints.getStyle(info);
      return pointStyle.show
        ? [{
          group: pointStyle.annotationGroup,
          mark: "scatter-point" as const,
          name: same(point.fullName),
        }]
        : [];
    });
  });
}

function dimensions(
  data: ScatterDataTransformed,
  places: ScatterPlace[],
): { dimension: DataDimension; how: How; drawn: DimensionMember[] }[] {
  return [
    {
      dimension: data.pane,
      how: "panels" as const,
      drawn: inDrawnOrder(places.map((p) => p.members.paneMember)),
    },
    {
      dimension: data.tier,
      how: "chart-rows" as const,
      drawn: inDrawnOrder(places.map((p) => p.members.tierMember)),
    },
    {
      dimension: data.lane,
      how: "chart-cols" as const,
      drawn: inDrawnOrder(places.map((p) => p.members.laneMember)),
    },
    {
      dimension: data.series,
      how: "colours" as const,
      drawn: data.series?.members ?? [],
    },
    {
      dimension: data.indicator,
      how: "points" as const,
      drawn: data.indicator?.members ?? [],
    },
  ].flatMap((d) =>
    d.dimension === undefined ? [] : [{ ...d, dimension: d.dimension }]
  );
}

export function describeScatter(
  inputs: ScatterInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const scatter = scatterOf(inputs);
  const { data, places, groups, writeX, writeY } = scatter;
  const listed = isListed(
    groups.reduce((n, g) => n + g.points.length, 0),
    options,
  );
  return [
    say(KIND, { kind: "scatter", mark: undefined }),
    ...figureTextSentences(inputs),
    ...dimensions(data, places).flatMap(({ dimension, how, drawn }) =>
      dimensionSentence(dimension, how, drawn, listed)
    ),
    ...legendSentences(inputs),
    ...(present(data.xValueAxisLabel)
      ? [say(AXIS_LABEL, {
        axis: "horizontal",
        label: data.xValueAxisLabel.trim(),
      })]
      : []),
    ...(present(data.yValueAxisLabel)
      ? [say(AXIS_LABEL, {
        axis: "vertical",
        label: data.yValueAxisLabel.trim(),
      })]
      : []),
    ...groups.flatMap((group): DescriptionParts => {
      const lead = leadOf(data, group);
      const points = withRanks(group.points, options);
      if (points.length === 0 || listed || !isSummarised(points)) {
        return [say(POINT_LIST, { lead, points: points.map((p) => p.phrase) })];
      }
      return [
        say(POINT_SUMMARY, {
          lead,
          count: points.length,
          across: endsOf(points, "x", (p) => p.phrase.name),
          up: endsOf(points, "y", (p) => p.phrase.name),
        }),
        ...points.filter((p) => isAlwaysStated(p.item, options)).map((p) =>
          say(POINT_STATED, { point: p.phrase })
        ),
      ];
    }),
    ...(data.referenceLines ?? []).flatMap((line) => {
      const where = whereOf(places, (p) => namesSubChart(line, p.members));
      return where === undefined ? [] : [say(REFERENCE_LINE, {
        value: (line.valueAxis === "x" ? writeX : writeY)(line.value),
        label: present(line.label) ? line.label : undefined,
        axis: line.valueAxis === "x" ? "horizontal" : "vertical",
        where,
      })];
    }),
    ...noteSentences(data.subChartTexts, places),
    ...annotationSentences(inputs, carriersOf(scatter)),
  ];
}

export function scatterAltText(
  inputs: ScatterInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, places, groups } = scatterOf(inputs);
  const statements: DimensionStatement[] = dimensions(data, places).map((
    d,
  ) => ({
    name: d.dimension.name,
    how: d.how,
    count: d.drawn.length,
  }));
  const points = groups.flatMap((g) => g.points);
  return [
    say(ALT_KIND, {
      kind: "scatter",
      mark: undefined,
      title: present(inputs.title) ? inputs.title.trim() : undefined,
    }),
    ...(statements.length === 0
      ? []
      : [say(ALT_SHOWS, { dimensions: statements })]),
    ...(points.length === 0 ? [] : [say(ALT_POINTS, {
      across: endsOf(points, "x", (p) => p.fullName),
      up: endsOf(points, "y", (p) => p.fullName),
      always: points.filter((p) => isAlwaysStated(p.item, options)).map((
        p,
      ) => ({
        ...p.phrase,
        name: p.fullName,
      })),
    })]),
  ];
}
