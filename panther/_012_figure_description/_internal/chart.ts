// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  ALL_CHART_VALUE_AXES,
  type ChartSeriesInfo,
  type ChartUncertaintyValues,
  type ChartValueAxis,
  type ChartValueAxisLimits,
  type ChartValueInfo,
  type ChartValues,
  type DataDimension,
  type DimensionMember,
  type FigureInputsBase,
  type FiscalYearRule,
  getDimensionMembers,
  getPeriodIdFromTime,
  getSubChartMembers,
  getValueAxisOfSeries,
  type MergedContentStyle,
  namesSubChart,
  type PeriodType,
  type ReferenceLineDataConfig,
  type SecondValueAxisDataTransformed,
  type SubChartMembers,
  type SubChartTextDataConfig,
  type TickLabelFormatterOption,
  type TranslatableString,
  type ValueRange,
} from "../deps.ts";
import {
  annotationSentences,
  type DescriptionParts,
  dimensionSentence,
  figureTextSentences,
  fullNameOf,
  type GroupCarrier,
  inDrawnOrder,
  itemOf,
  legendSentences,
  nameOf,
  present,
  whereOf,
} from "./common.ts";
import {
  ALT_EXTREMES,
  ALT_KIND,
  ALT_RUNS,
  ALT_SHOWS,
  AXIS_LABEL,
  type DimensionStatement,
  KIND,
  type Lead,
  type Mark,
  NO_VALUE_IN,
  NOTE,
  type Period,
  periodName,
  REFERENCE_LINE,
  type Run,
  RUN_SUMMARY,
  SECOND_AXIS,
  STACKED,
  TIME_SPAN,
  VALUE_LIST,
} from "./figure_words.ts";
import { say } from "./language.ts";
import { groupSentences, rankedSentences } from "./listing.ts";
import {
  axisWriter,
  byValueDescending,
  type GroupValue,
  isAlwaysStated,
  isListed,
  type ResolvedOptions,
  same,
  withRanks,
} from "./values.ts";

export type ChartData = {
  pane?: DataDimension;
  tier?: DataDimension;
  lane?: DataDimension;
  series?: DataDimension;
  values: ChartValues;
  uncertaintyValues?: ChartUncertaintyValues;
  valueAxisLimits: ChartValueAxisLimits;
  secondValueAxis?: SecondValueAxisDataTransformed;
  referenceLines?: ReferenceLineDataConfig[];
  subChartTexts?: SubChartTextDataConfig[];
};

// What a chart's value index runs along: a category of its indicator, or a
// period of its time axis.
export type ChartAlong =
  | { kind: "categories"; indicator: DataDimension; how: "across" | "down" }
  | {
    kind: "periods";
    name: string;
    periodType: PeriodType;
    fiscalYear?: FiscalYearRule;
    timeMin: number;
    nTimePoints: number;
    ethiopian: boolean;
  };

export type ChartMasks = {
  visibleIndicatorsByPane?: number[][];
  visibleTiersByPane?: number[][];
  visibleLanesByPane?: number[][];
  byTierOrLane?: { dimension: "tier" | "lane"; masks: number[][][] };
};

export type ChartSpec = {
  kind: "chart-ov" | "chart-oh" | "timeseries";
  inputs: FigureInputsBase;
  data: ChartData;
  along: ChartAlong;
  masks: ChartMasks;
  valueAxisLabel: string | undefined;
  content: MergedContentStyle;
  formatters: Readonly<Record<ChartValueAxis, TickLabelFormatterOption>>;
  // The dimension whose members each get their own value axis range, where
  // the value axis's style gives each its own.
  ownLimits: "tier" | "lane" | undefined;
};

type ChartPlace = {
  i_pane: number;
  i_tier: number;
  i_lane: number;
  slotOrder: number[];
  labels: string[];
  members: SubChartMembers;
};

type ChartGroup = {
  place: ChartPlace;
  i_series: number;
  axis: ChartValueAxis;
  values: GroupValue[];
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// Every chart the figure draws, pane by pane, tier by tier, then lane by
// lane, each with its slots in the order it draws them.
function chartPlaces(spec: ChartSpec): ChartPlace[] {
  const { data, masks } = spec;
  const nValues = spec.along.kind === "categories"
    ? spec.along.indicator.members.length
    : spec.along.nTimePoints;
  const allTiers = range(getDimensionMembers(data.tier).length);
  const allLanes = range(getDimensionMembers(data.lane).length);
  return getDimensionMembers(data.pane).flatMap((_, i_pane) => {
    const byTierOrLane = masks.byTierOrLane;
    const ownMasks = byTierOrLane?.masks[i_pane];
    const indicesOf = (
      dimension: "tier" | "lane",
      visible: number[] | undefined,
      all: number[],
    ) =>
      byTierOrLane?.dimension === dimension && ownMasks !== undefined
        ? (visible ?? all).filter((i) => (ownMasks[i]?.length ?? 0) > 0)
        : visible ?? all;
    const tiers = indicesOf(
      "tier",
      masks.visibleTiersByPane?.[i_pane],
      allTiers,
    );
    const lanes = indicesOf(
      "lane",
      masks.visibleLanesByPane?.[i_pane],
      allLanes,
    );
    return tiers.flatMap((i_tier) =>
      lanes.map((i_lane): ChartPlace => {
        const members = getSubChartMembers(data, { i_pane, i_tier, i_lane });
        return {
          i_pane,
          i_tier,
          i_lane,
          slotOrder: byTierOrLane !== undefined && ownMasks !== undefined
            ? ownMasks[byTierOrLane.dimension === "tier" ? i_tier : i_lane] ??
              []
            : masks.visibleIndicatorsByPane?.[i_pane] ?? range(nValues),
          labels: [
            members.paneMember?.label,
            members.tierMember?.label,
            members.laneMember?.label,
          ].filter((l): l is string => l !== undefined),
          members,
        };
      })
    );
  });
}

function periodAt(along: Extract<ChartAlong, { kind: "periods" }>, i: number) {
  return {
    id: getPeriodIdFromTime(along.timeMin + i, along.periodType),
    type: along.periodType,
    fiscalYear: along.fiscalYear,
    ethiopian: along.ethiopian,
  } satisfies Period;
}

function nameAt(along: ChartAlong, i: number): TranslatableString {
  return along.kind === "categories"
    ? same(along.indicator.members[i].label)
    : periodName(periodAt(along, i));
}

function alongCoordinate(
  along: ChartAlong,
  i: number,
): readonly [string, string] {
  return along.kind === "categories"
    ? [along.indicator.name, along.indicator.members[i].id]
    : [along.name, String(periodAt(along, i).id)];
}

function limitsOf(
  spec: ChartSpec,
  axis: ChartValueAxis,
): ChartValueAxisLimits | undefined {
  return axis === "first"
    ? spec.data.valueAxisLimits
    : spec.data.secondValueAxis?.valueAxisLimits;
}

// The range the transformed data holds for the axis a series stands on, in
// its chart, where the figure's own axis would round it out to its ticks.
function rangeOf(
  spec: ChartSpec,
  axis: ChartValueAxis,
  place: ChartPlace,
): ValueRange {
  const pane = limitsOf(spec, axis)?.paneLimits[place.i_pane];
  if (pane === undefined) {
    return { valueMin: 0, valueMax: 0 };
  }
  const own = spec.ownLimits === "tier"
    ? pane.tierLimits[place.i_tier]
    : spec.ownLimits === "lane"
    ? pane.laneLimits[place.i_lane]
    : undefined;
  return own ?? pane;
}

function chartGroups(spec: ChartSpec, places: ChartPlace[]): ChartGroup[] {
  const { data, along } = spec;
  const axisOf = getValueAxisOfSeries(
    data.series,
    data.secondValueAxis?.seriesMemberIds,
  );
  return places.flatMap((place) =>
    getDimensionMembers(data.series).map((seriesMember, i_series) => {
      const axis = axisOf(i_series);
      const write = axisWriter(spec.formatters[axis]);
      const at =
        data.values[place.i_pane][place.i_tier][place.i_lane][i_series];
      const bounds = data.uncertaintyValues;
      const values = place.slotOrder.flatMap((i): GroupValue[] => {
        const value = at[i];
        if (value === undefined) {
          return [];
        }
        const lb = bounds
          ?.lb[place.i_pane][place.i_tier][place.i_lane][i_series][i];
        const ub = bounds
          ?.ub[place.i_pane][place.i_tier][place.i_lane][i_series][i];
        return [{
          item: itemOf([
            [data.pane?.name, place.members.paneMember?.id],
            [data.tier?.name, place.members.tierMember?.id],
            [data.lane?.name, place.members.laneMember?.id],
            [data.series?.name, seriesMember?.id],
            alongCoordinate(along, i),
          ]),
          value,
          phrase: {
            name: nameAt(along, i),
            value: write(value),
            ...(lb === undefined || ub === undefined
              ? {}
              : { bounds: { lb: write(lb), ub: write(ub) } }),
          },
        }];
      });
      return { place, i_series, axis, values };
    })
  );
}

function leadOf(
  spec: ChartSpec,
  group: { place: ChartPlace; i_series: number },
) {
  return {
    ...(group.place.labels.length === 0
      ? {}
      : { place: { kind: "chart" as const, labels: group.place.labels } }),
    ...(spec.data.series === undefined
      ? {}
      : { series: spec.data.series.members[group.i_series].label }),
  } satisfies Lead;
}

function seriesInfo(
  spec: ChartSpec,
  place: ChartPlace,
  i_series: number,
  axis: ChartValueAxis,
): ChartSeriesInfo {
  const { data } = spec;
  const nSerieses = getDimensionMembers(data.series).length;
  return {
    i_series,
    isFirstSeries: i_series === 0,
    isLastSeries: i_series === nSerieses - 1,
    seriesMember: data.series?.members[i_series],
    valueAxis: axis,
    nSerieses,
    seriesValueArrays: data.values[place.i_pane][place.i_tier][place.i_lane],
    nValues: spec.along.kind === "categories"
      ? spec.along.indicator.members.length
      : spec.along.nTimePoints,
    i_pane: place.i_pane,
    nPanes: getDimensionMembers(data.pane).length,
    paneMember: place.members.paneMember,
    i_tier: place.i_tier,
    nTiers: getDimensionMembers(data.tier).length,
    tierMember: place.members.tierMember,
    i_lane: place.i_lane,
    nLanes: getDimensionMembers(data.lane).length,
    laneMember: place.members.laneMember,
  };
}

function valueInfoOf(
  spec: ChartSpec,
  place: ChartPlace,
  series: ChartSeriesInfo,
  axis: ChartValueAxis,
  i_value: number,
  value: number,
): ChartValueInfo {
  const { valueMin, valueMax } = rangeOf(spec, axis, place);
  return {
    ...series,
    value,
    i_value,
    isFirstValue: i_value === place.slotOrder[0],
    isLastValue: i_value === place.slotOrder[place.slotOrder.length - 1],
    valueMin,
    valueMax,
    indicatorMember: spec.along.kind === "categories"
      ? spec.along.indicator.members[i_value]
      : undefined,
  };
}

// The line a chart draws at a slot between the values of the series on one
// value axis, as it joins them: from the first series with a value there,
// and, where the style does not join across a gap, up to the next series
// with none.
function connectorCarriers(
  spec: ChartSpec,
  places: ChartPlace[],
  groups: ChartGroup[],
): GroupCarrier[] {
  const { content, data, along } = spec;
  return places.flatMap((place) =>
    ALL_CHART_VALUE_AXES.flatMap((axis) => {
      const onAxis = groups
        .filter((g) => g.place === place && g.axis === axis)
        .map((g) => g.i_series);
      const at = data.values[place.i_pane][place.i_tier][place.i_lane];
      return place.slotOrder.flatMap((i_value): GroupCarrier[] => {
        const cells = onAxis.map((i_series) => ({
          i_series,
          value: at[i_series][i_value],
        }));
        const start = cells.findIndex((c) => c.value !== undefined);
        const gap = content.connectors.joinAcrossGaps
          ? -1
          : cells.findIndex((c, i) => i > start && c.value === undefined);
        const endpoints = cells
          .slice(0, gap === -1 ? undefined : gap)
          .flatMap(({ i_series, value }) =>
            value === undefined ? [] : [{ i_series, value }]
          );
        if (endpoints.length < 2) {
          return [];
        }
        const [{ i_series, value }] = endpoints;
        const first = valueInfoOf(
          spec,
          place,
          seriesInfo(spec, place, i_series, axis),
          axis,
          i_value,
          value,
        );
        const style = content.connectors.getStyle({
          valueAxis: axis,
          i_value,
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
          seriesIndices: endpoints.map((e) => e.i_series),
          seriesMembers: endpoints.map((e) => data.series?.members[e.i_series]),
          values: endpoints.map((e) => e.value),
        });
        return style.show
          ? [{
            group: style.annotationGroup,
            mark: "chart-connector",
            name: fullNameOf(nameAt(along, i_value), place.labels),
          }]
          : [];
      });
    })
  );
}

// What the merged style draws for each series, and the marks that carry an
// annotation's group, as the chart's content resolves them.
function resolveMarks(
  spec: ChartSpec,
  places: ChartPlace[],
  groups: ChartGroup[],
): { mark: Mark | undefined; drawsBars: boolean; carriers: GroupCarrier[] } {
  const { content, data, along } = spec;
  const kindsBySeries = new Map<number, Set<Mark>>();
  const carriers: GroupCarrier[] = [];
  for (const group of groups) {
    const { place, i_series, axis } = group;
    const info = seriesInfo(spec, place, i_series, axis);
    const kinds = kindsBySeries.get(i_series) ?? new Set<Mark>();
    kindsBySeries.set(i_series, kinds);
    const seriesLabel = data.series?.members[i_series].label;
    const line = content.lines.getStyle(info);
    const area = content.areas.getStyle(info);
    const seriesName = same(nameOf([seriesLabel, ...place.labels]));
    if (line.show) {
      kinds.add("lines");
      carriers.push({
        group: line.annotationGroup,
        mark: "chart-line-series",
        name: seriesName,
      });
    }
    if (area.show) {
      kinds.add("areas");
      carriers.push({
        group: area.annotationGroup,
        mark: "chart-area-series",
        name: seriesName,
      });
    }
    const at = data.values[place.i_pane][place.i_tier][place.i_lane][i_series];
    place.slotOrder.forEach((i_value) => {
      const value = at[i_value];
      if (value === undefined) {
        return;
      }
      const valueInfo = valueInfoOf(spec, place, info, axis, i_value, value);
      const name = fullNameOf(nameAt(along, i_value), [
        seriesLabel,
        ...place.labels,
      ]);
      const bar = content.bars.getStyle(valueInfo);
      const point = content.points.getStyle(valueInfo);
      if (bar.show) {
        kinds.add("bars");
        carriers.push({ group: bar.annotationGroup, mark: "chart-bar", name });
      }
      if (point.show) {
        kinds.add("points");
        carriers.push({
          group: point.annotationGroup,
          mark: "chart-data-point",
          name,
        });
      }
    });
  }
  const sets = [...kindsBySeries.values()].filter((s) => s.size > 0);
  const only = sets.length > 0 &&
      sets.every((s) => s.size === 1 && [...s][0] === [...sets[0]][0])
    ? [...sets[0]][0]
    : undefined;
  return {
    mark: only,
    drawsBars: sets.some((s) => s.has("bars")),
    carriers: [...carriers, ...connectorCarriers(spec, places, groups)],
  };
}

function valueSentences(
  spec: ChartSpec,
  groups: ChartGroup[],
  listed: boolean,
  options: ResolvedOptions,
): DescriptionParts {
  return groups.flatMap((group) => {
    const lead = leadOf(spec, group);
    return spec.along.kind === "periods"
      ? runSentences(
        spec.along,
        lead,
        withRanks(group.values, options),
        listed,
        options,
      )
      : groupSentences(lead, "values", group.values, listed, options, {
        median: axisWriter(spec.formatters[group.axis]),
      });
  });
}

function runSentences(
  along: Extract<ChartAlong, { kind: "periods" }>,
  lead: Lead,
  values: GroupValue[],
  listed: boolean,
  options: ResolvedOptions,
): DescriptionParts {
  const present = new Set(
    values.map((groupValue) => groupValue.phrase.name.en),
  );
  const missing = range(along.nTimePoints)
    .map((i) => periodName(periodAt(along, i)))
    .filter((name) => !present.has(name.en));
  if (listed || values.length === 0) {
    return [
      say(VALUE_LIST, {
        lead,
        what: "values",
        values: values.map((groupValue) => groupValue.phrase),
      }),
      ...(values.length === 0 || missing.length === 0
        ? []
        : [say(NO_VALUE_IN, { lead, periods: missing })]),
    ];
  }
  const at = (groupValue: GroupValue) => ({
    value: groupValue.phrase.value,
    period: groupValue.phrase.name,
  });
  const sorted = byValueDescending(values);
  return [
    say(RUN_SUMMARY, {
      lead,
      first: at(values[0]),
      last: at(values[values.length - 1]),
      highest: at(sorted[0]),
      lowest: at(sorted[sorted.length - 1]),
      noValue: missing.length,
    }),
    ...rankedSentences(values, options),
  ];
}

// Each stack's total, where the merged style stacks the bars: the values of a
// slot on one value axis summed.
function totalSentences(
  spec: ChartSpec,
  places: ChartPlace[],
  groups: ChartGroup[],
  listed: boolean,
): DescriptionParts {
  return places.flatMap((place) =>
    ALL_CHART_VALUE_AXES.flatMap((axis) => {
      const onAxis = groups.filter((g) => g.place === place && g.axis === axis);
      if (onAxis.length < 2) {
        return [];
      }
      const write = axisWriter(spec.formatters[axis]);
      const totals = place.slotOrder.flatMap((i) => {
        const at = onAxis.flatMap((g) => {
          const value = spec.data.values[place.i_pane][place.i_tier][
            place.i_lane
          ][g.i_series][i];
          return value === undefined ? [] : [value];
        });
        if (at.length === 0) {
          return [];
        }
        const total = at.reduce((a, b) => a + b, 0);
        return [{
          item: {},
          value: total,
          phrase: { name: nameAt(spec.along, i), value: write(total) },
        }];
      });
      const lead: Lead = {
        ...(place.labels.length === 0
          ? {}
          : { place: { kind: "chart", labels: place.labels } }),
        secondAxis: axis === "second",
      };
      return groupSentences(lead, "totals", totals, listed, NO_VALUE_STATED, {
        median: write,
      });
    })
  );
}

// A stack's total is no value of the data, so no caller names one.
const NO_VALUE_STATED: ResolvedOptions = {
  alwaysStated: [],
  listValuesUpTo: 0,
};

function lineSentences(
  spec: ChartSpec,
  places: ChartPlace[],
): DescriptionParts {
  return (spec.data.referenceLines ?? []).flatMap((line) => {
    const axis = line.valueAxis ?? "first";
    if (axis === "second" && spec.data.secondValueAxis === undefined) {
      return [];
    }
    const where = whereOf(places, (p) => namesSubChart(line, p.members));
    return where === undefined ? [] : [say(REFERENCE_LINE, {
      value: axisWriter(spec.formatters[axis])(line.value),
      label: present(line.label) ? line.label : undefined,
      axis: axis === "second" ? "second" : "value",
      where,
    })];
  });
}

export function noteSentences(
  texts: readonly SubChartTextDataConfig[] | undefined,
  places: readonly { labels: string[]; members: SubChartMembers }[],
): DescriptionParts {
  return (texts ?? []).flatMap((text) => {
    const where = whereOf(places, (p) => namesSubChart(text, p.members));
    return where === undefined || !present(text.text)
      ? []
      : [say(NOTE, { text: text.text, where })];
  });
}

function drawnMembers(
  places: ChartPlace[],
  of: (place: ChartPlace) => DimensionMember | undefined,
): DimensionMember[] {
  return inDrawnOrder(places.map(of));
}

function dimensionStatements(
  spec: ChartSpec,
  places: ChartPlace[],
): {
  statement: DimensionStatement;
  dimension: DataDimension;
  drawn: DimensionMember[];
}[] {
  const { data, along } = spec;
  const entries: {
    dimension: DataDimension | undefined;
    how: DimensionStatement["how"];
    drawn: DimensionMember[];
  }[] = [
    ...(along.kind === "categories"
      ? [{
        dimension: along.indicator,
        how: along.how,
        drawn: inDrawnOrder(
          places.flatMap((p) =>
            p.slotOrder.map((i) => along.indicator.members[i])
          ),
        ),
      }]
      : []),
    {
      dimension: data.series,
      how: "colours",
      drawn: data.series?.members ?? [],
    },
    {
      dimension: data.pane,
      how: "panels",
      drawn: drawnMembers(places, (p) => p.members.paneMember),
    },
    {
      dimension: data.tier,
      how: "chart-rows",
      drawn: drawnMembers(places, (p) => p.members.tierMember),
    },
    {
      dimension: data.lane,
      how: "chart-cols",
      drawn: drawnMembers(places, (p) => p.members.laneMember),
    },
  ];
  return entries.flatMap(({ dimension, how, drawn }) =>
    dimension === undefined ? [] : [{
      statement: { name: dimension.name, how, count: drawn.length },
      dimension,
      drawn,
    }]
  );
}

export function describeChart(
  spec: ChartSpec,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, along, inputs } = spec;
  const places = chartPlaces(spec);
  const groups = chartGroups(spec, places);
  const listed = isListed(
    groups.reduce((n, g) => n + g.values.length, 0),
    options,
  );
  const { mark, drawsBars, carriers } = resolveMarks(spec, places, groups);
  const stacked = drawsBars && spec.content.bars.stacking === "stacked";
  const secondSeries = data.secondValueAxis === undefined
    ? []
    : (data.series?.members ?? []).filter((m) =>
      data.secondValueAxis?.seriesMemberIds.includes(m.id)
    );
  return [
    say(KIND, { kind: spec.kind, mark }),
    ...figureTextSentences(inputs),
    ...dimensionStatements(spec, places).flatMap((
      { statement, dimension, drawn },
    ) => dimensionSentence(dimension, statement.how, drawn, listed)),
    ...(along.kind === "periods" && along.nTimePoints > 0
      ? [say(TIME_SPAN, {
        first: periodAt(along, 0),
        last: periodAt(along, along.nTimePoints - 1),
      })]
      : []),
    ...legendSentences(inputs),
    ...(present(spec.valueAxisLabel)
      ? [say(AXIS_LABEL, { axis: "value", label: spec.valueAxisLabel.trim() })]
      : []),
    ...(secondSeries.length === 0 ? [] : [say(SECOND_AXIS, {
      label: present(data.secondValueAxis?.axisLabel)
        ? data.secondValueAxis.axisLabel.trim()
        : undefined,
      series: secondSeries.map((m) => m.label),
    })]),
    ...(stacked
      ? [say(STACKED, {
        along: along.kind === "categories" ? "categories" : "periods",
      })]
      : []),
    ...valueSentences(spec, groups, listed, options),
    ...(stacked ? totalSentences(spec, places, groups, listed) : []),
    ...lineSentences(spec, places),
    ...noteSentences(data.subChartTexts, places),
    ...annotationSentences(inputs, carriers),
  ];
}

export function chartAltText(
  spec: ChartSpec,
  options: ResolvedOptions,
): DescriptionParts {
  const places = chartPlaces(spec);
  const groups = chartGroups(spec, places);
  const { mark } = resolveMarks(spec, places, groups);
  const title = present(spec.inputs.title)
    ? spec.inputs.title.trim()
    : undefined;
  const dimensions = dimensionStatements(spec, places).map((d) => d.statement);
  const named = groups.flatMap((g) =>
    g.values.map((groupValue) => ({
      ...groupValue,
      phrase: {
        name: fullNameOf(groupValue.phrase.name, [
          spec.data.series?.members[g.i_series].label,
          ...g.place.labels,
        ]),
        value: groupValue.phrase.value,
      },
    }))
  );
  const always = named
    .filter((groupValue) => isAlwaysStated(groupValue.item, options))
    .map((groupValue) => groupValue.phrase);
  const values = spec.along.kind === "periods"
    ? groups.filter((g) => g.values.length > 0).map((g): Run => {
      const at = (groupValue: GroupValue) => ({
        value: groupValue.phrase.value,
        period: groupValue.phrase.name,
      });
      const outer = nameOf([
        spec.data.series?.members[g.i_series].label,
        ...g.place.labels,
      ]);
      return {
        name: outer === "" ? undefined : outer,
        first: at(g.values[0]),
        last: at(g.values[g.values.length - 1]),
      };
    })
    : undefined;
  const sorted = byValueDescending(named);
  return [
    say(ALT_KIND, { kind: spec.kind, mark, title }),
    ...(dimensions.length === 0 ? [] : [say(ALT_SHOWS, { dimensions })]),
    ...(values !== undefined
      ? values.length === 0 ? [] : [say(ALT_RUNS, { runs: values, always })]
      : sorted.length === 0
      ? []
      : [say(ALT_EXTREMES, {
        what: "value",
        top: sorted[0].phrase,
        bottom: sorted.length === 1
          ? undefined
          : sorted[sorted.length - 1].phrase,
        always,
      })]),
  ];
}
