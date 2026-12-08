// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildPieSliceInfo,
  CustomFigureStyle,
  type DimensionMember,
  getDimensionMembers,
  getPieDataTransformed,
  OTHER_SERIES_ID,
  type PieDataTransformed,
  type PieInputs,
  resolvePieTotal,
} from "../deps.ts";
import {
  type DescriptionParts,
  dimensionSentence,
  figureTextSentences,
  fullNameOf,
  inDrawnOrder,
  itemOf,
  legendSentences,
  present,
} from "./common.ts";
import {
  ALT_EXTREMES,
  ALT_KIND,
  ALT_SHOWS,
  type DimensionStatement,
  GROUPED_SLICE,
  type How,
  KIND,
  type Lead,
  PIE_TOTAL,
} from "./figure_words.ts";
import { say } from "./language.ts";
import { groupSentences } from "./listing.ts";
import {
  byValueDescending,
  type GroupValue,
  isAlwaysStated,
  isListed,
  numberText,
  percentText,
  type ResolvedOptions,
  same,
} from "./values.ts";

type Pie = { labels: string[]; slices: GroupValue[] };

// Every pie the figure draws, one for each member of its repeat column in
// each chart, and its slices in the order the pie draws them, a value it
// does not hold left out.
function piesOf(inputs: PieInputs): { data: PieDataTransformed; pies: Pie[] } {
  const style = new CustomFigureStyle(inputs.style).getMergedPieStyle();
  const formatter = style.content.slices.textFormatter;
  const data = getPieDataTransformed(inputs.data);
  const pies = getDimensionMembers(data.pane).flatMap((pane, i_pane) =>
    getDimensionMembers(data.tier).flatMap((tier, i_tier) =>
      getDimensionMembers(data.lane).flatMap((lane, i_lane) =>
        getDimensionMembers(data.indicator).map((indicator, i_indicator) => {
          const indices = { i_pane, i_tier, i_lane, i_indicator };
          const defined = getDimensionMembers(data.series).flatMap(
            (series, i_series) => {
              const value = data.values[i_pane][i_tier][i_lane][i_series]?.[
                i_indicator
              ];
              return value === undefined ? [] : [{ series, i_series, value }];
            },
          );
          const { declaredTotal } = resolvePieTotal(
            data.total,
            defined.reduce((a, d) => a + d.value, 0),
          );
          const slices = defined.map(
            ({ series, i_series, value }): GroupValue => {
              const share = declaredTotal > 0
                ? value / declaredTotal
                : undefined;
              const info = buildPieSliceInfo(
                data,
                indices,
                i_series,
                value,
                share ?? 0,
                declaredTotal,
              );
              const written = formatter === "none" ? "" : formatter(info);
              return {
                item: itemOf([
                  [data.pane?.name, pane?.id],
                  [data.tier?.name, tier?.id],
                  [data.lane?.name, lane?.id],
                  [data.indicator?.name, indicator?.id],
                  [data.series?.name, series?.id],
                ]),
                value,
                phrase: {
                  name: same(series?.label ?? ""),
                  value: written === "" ? numberText(value) : written,
                  ...(share === undefined ? {} : { share: percentText(share) }),
                },
              };
            },
          );
          return {
            labels: [pane, tier, lane, indicator].flatMap((m) =>
              m === undefined ? [] : [m.label]
            ),
            slices,
          };
        })
      )
    )
  );
  return { data, pies };
}

function dimensions(
  data: PieDataTransformed,
): {
  dimension: PieDataTransformed["pane"];
  how: How;
  drawn: DimensionMember[];
}[] {
  return [
    { dimension: data.pane, how: "panels" as const },
    { dimension: data.tier, how: "chart-rows" as const },
    { dimension: data.lane, how: "chart-cols" as const },
    { dimension: data.indicator, how: "pies" as const },
    { dimension: data.series, how: "slices" as const },
  ].map((d) => ({ ...d, drawn: inDrawnOrder(d.dimension?.members ?? []) }));
}

function leadOf(pie: Pie): Lead {
  return pie.labels.length === 0
    ? {}
    : { place: { kind: "pie", labels: pie.labels } };
}

export function describePie(
  inputs: PieInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, pies } = piesOf(inputs);
  const listed = isListed(
    pies.reduce((n, p) => n + p.slices.length, 0),
    options,
  );
  const grouped = data.series?.members.find((m) => m.id === OTHER_SERIES_ID);
  return [
    say(KIND, { kind: "pie", mark: undefined }),
    ...figureTextSentences(inputs),
    ...dimensions(data).flatMap(({ dimension, how, drawn }) =>
      dimensionSentence(dimension, how, drawn, listed)
    ),
    ...legendSentences(inputs),
    ...(typeof data.total === "number"
      ? [say(PIE_TOTAL, { total: numberText(data.total) })]
      : []),
    ...(grouped === undefined
      ? []
      : [say(GROUPED_SLICE, { label: grouped.label })]),
    ...pies.flatMap((pie) =>
      groupSentences(leadOf(pie), "slices", pie.slices, listed, options, {})
    ),
  ];
}

export function pieAltText(
  inputs: PieInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, pies } = piesOf(inputs);
  const statements: DimensionStatement[] = dimensions(data).flatMap((d) =>
    d.dimension === undefined
      ? []
      : [{ name: d.dimension.name, how: d.how, count: d.drawn.length }]
  );
  const slices = pies.flatMap((pie) =>
    pie.slices.map((s) => ({
      ...s,
      phrase: { ...s.phrase, name: fullNameOf(s.phrase.name, pie.labels) },
    }))
  );
  const sorted = byValueDescending(slices);
  return [
    say(ALT_KIND, {
      kind: "pie",
      mark: undefined,
      title: present(inputs.title) ? inputs.title.trim() : undefined,
    }),
    ...(statements.length === 0
      ? []
      : [say(ALT_SHOWS, { dimensions: statements })]),
    ...(sorted.length === 0 ? [] : [say(ALT_EXTREMES, {
      what: "slice",
      top: sorted[0].phrase,
      bottom: sorted.length === 1
        ? undefined
        : sorted[sorted.length - 1].phrase,
      always: slices.filter((s) => isAlwaysStated(s.item, options)).map((s) =>
        s.phrase
      ),
    })]),
  ];
}
