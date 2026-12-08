// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildMapAreaInfo,
  CustomFigureStyle,
  type DataDimension,
  type DimensionMember,
  getDimensionMembers,
  getFeatureMatchKey,
  getMapDataTransformed,
  getSubChartMembers,
  type MapDataTransformed,
  type MapInputs,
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
  type How,
  KIND,
  type Lead,
  NO_VALUE_AREAS,
} from "./figure_words.ts";
import { say } from "./language.ts";
import { groupSentences } from "./listing.ts";
import {
  byValueDescending,
  type GroupValue,
  isAlwaysStated,
  isListed,
  numberText,
  type ResolvedOptions,
  same,
} from "./values.ts";

type DrawnMap = { labels: string[]; values: GroupValue[]; noValue: number };

// Every map the figure draws, chart by chart, and each of its areas in the
// order its geography holds them.
function mapsOf(
  inputs: MapInputs,
): { data: MapDataTransformed; areaIds: string[]; maps: DrawnMap[] } {
  const style = new CustomFigureStyle(inputs.style).getMergedMapStyle();
  const formatter = style.content.mapAreas.textFormatter;
  const data = getMapDataTransformed(inputs.data);
  const areaIds = data.geoFeatures.map((feature) =>
    getFeatureMatchKey(feature, data.mapArea.matchProp)
  );
  const maps = getDimensionMembers(data.pane).flatMap((_, i_pane) =>
    getDimensionMembers(data.tier).flatMap((_, i_tier) =>
      getDimensionMembers(data.lane).map((_, i_lane): DrawnMap => {
        const members = getSubChartMembers(data, { i_pane, i_tier, i_lane });
        const valueMap = data.valueMaps[i_pane][i_tier][i_lane];
        const values = data.geoFeatures.flatMap((feature, i): GroupValue[] => {
          const id = areaIds[i];
          const value = valueMap[id];
          if (value === undefined) {
            return [];
          }
          const written = formatter === "none" ? undefined : formatter(
            buildMapAreaInfo(
              id,
              feature,
              value,
              i_pane,
              i_tier,
              i_lane,
              members,
            ),
          );
          return [{
            item: itemOf([
              [data.mapArea.name, id],
              [data.pane?.name, members.paneMember?.id],
              [data.tier?.name, members.tierMember?.id],
              [data.lane?.name, members.laneMember?.id],
            ]),
            value,
            phrase: {
              name: same(id),
              value: written === undefined || written === ""
                ? numberText(value)
                : written,
            },
          }];
        });
        return {
          labels: [
            members.paneMember?.label,
            members.tierMember?.label,
            members.laneMember?.label,
          ].filter((l): l is string => l !== undefined),
          values,
          noValue: areaIds.length - values.length,
        };
      })
    )
  );
  return { data, areaIds, maps };
}

function dimensions(
  data: MapDataTransformed,
  areaIds: string[],
): { dimension: DataDimension; how: How; drawn: DimensionMember[] }[] {
  const areas: DataDimension = {
    name: data.mapArea.name,
    members: areaIds.map((id) => ({ id, label: id })),
  };
  return [
    { dimension: data.pane, how: "panels" as const },
    { dimension: data.tier, how: "map-rows" as const },
    { dimension: data.lane, how: "map-cols" as const },
    { dimension: areas, how: "areas" as const },
  ].flatMap((d) =>
    d.dimension === undefined ? [] : [{
      ...d,
      dimension: d.dimension,
      drawn: inDrawnOrder(d.dimension.members),
    }]
  );
}

function leadOf(map: DrawnMap): Lead {
  return map.labels.length === 0
    ? {}
    : { place: { kind: "map", labels: map.labels } };
}

export function describeMap(
  inputs: MapInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, areaIds, maps } = mapsOf(inputs);
  const listed = isListed(areaIds.length * maps.length, options);
  return [
    say(KIND, { kind: "map", mark: undefined }),
    ...figureTextSentences(inputs),
    ...dimensions(data, areaIds).flatMap(({ dimension, how, drawn }) =>
      dimensionSentence(dimension, how, drawn, listed)
    ),
    ...legendSentences(inputs, data.valueRange),
    ...maps.flatMap((map) => [
      ...(map.values.length === 0 ? [] : groupSentences(
        leadOf(map),
        "areas",
        map.values,
        listed,
        options,
        { range: true },
      )),
      ...(map.noValue === 0
        ? []
        : [say(NO_VALUE_AREAS, { lead: leadOf(map), count: map.noValue })]),
    ]),
  ];
}

export function mapAltText(
  inputs: MapInputs,
  options: ResolvedOptions,
): DescriptionParts {
  const { data, areaIds, maps } = mapsOf(inputs);
  const statements: DimensionStatement[] = dimensions(data, areaIds).map((
    d,
  ) => ({
    name: d.dimension.name,
    how: d.how,
    count: d.drawn.length,
  }));
  const values = maps.flatMap((map) =>
    map.values.map((v) => ({
      ...v,
      phrase: { ...v.phrase, name: fullNameOf(v.phrase.name, map.labels) },
    }))
  );
  const sorted = byValueDescending(values);
  return [
    say(ALT_KIND, {
      kind: "map",
      mark: undefined,
      title: present(inputs.title) ? inputs.title.trim() : undefined,
    }),
    say(ALT_SHOWS, { dimensions: statements }),
    ...(sorted.length === 0 ? [] : [say(ALT_EXTREMES, {
      what: "value",
      top: sorted[0].phrase,
      bottom: sorted.length === 1
        ? undefined
        : sorted[sorted.length - 1].phrase,
      always: values.filter((v) => isAlwaysStated(v.item, options)).map((v) =>
        v.phrase
      ),
    })]),
  ];
}
