// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// Transforms raw JSON data into a chart's values for rendering
import { referenceLinesOn } from "./_axes/axis_configs.ts";
import {
  BLANK_SENTINEL,
  compareBlankLast,
  createArray,
  createDimensionMembers,
  type DataDimension,
  type DimensionMember,
  getDimensionMembers,
  getValidNumberOrUndefined,
  isBlankValue,
  type JsonArrayRow,
  type MemberSortConfig,
  sortDimensionMembers,
  sum,
} from "./deps.ts";
import {
  getSubChartMembers,
  namesSubChart,
  type SubChartDimensions,
} from "./sub_chart_members.ts";
import {
  type ChartValueAxisLimits,
  type ChartValueAxisPaneLimits,
  isRowBasedUncertainty,
  type ReferenceLine,
  type ReferenceLineDataConfig,
  type SecondValueAxisDataConfig,
  type SecondValueAxisDataTransformed,
  type SubChartTextDataConfig,
  type UncertaintyConfig,
} from "./types.ts";

// A dimension's member indices by id, built once for each dimension, so a
// row's member is found with no search of the members.
export type MemberIndices = { name: string; indexById: Map<string, number> };

// A dimension, named from its prop, or undefined when no prop is given.
// Members come in first-seen row order before labelReplacements and the sort
// apply.
export function buildDataDimension(
  rows: JsonArrayRow[],
  prop: string,
  labelReplacements: Record<string, string> | undefined,
  sort: MemberSortConfig | undefined,
): DataDimension;
export function buildDataDimension(
  rows: JsonArrayRow[],
  prop: string | undefined,
  labelReplacements: Record<string, string> | undefined,
  sort: MemberSortConfig | undefined,
): DataDimension | undefined;
export function buildDataDimension(
  rows: JsonArrayRow[],
  prop: string | undefined,
  labelReplacements: Record<string, string> | undefined,
  sort: MemberSortConfig | undefined,
): DataDimension | undefined {
  if (prop === undefined) {
    return undefined;
  }
  return {
    name: prop,
    members: sortDimensionMembers(
      createDimensionMembers(
        collectDimensionIds(rows, prop),
        labelReplacements,
      ),
      sort,
    ),
  };
}

export function getDimensionId(row: JsonArrayRow, prop: string): string {
  const value = row[prop];
  return isBlankValue(value) ? BLANK_SENTINEL : String(value);
}

export function getUncertaintyMemberId(
  row: JsonArrayRow,
  uncertaintyProp: string,
): string {
  return String(row[uncertaintyProp]);
}

export function isPointEstimateRow(
  row: JsonArrayRow,
  uncertainty: UncertaintyConfig | undefined,
): boolean {
  return uncertainty === undefined || !isRowBasedUncertainty(uncertainty) ||
    getUncertaintyMemberId(row, uncertainty.uncertaintyProp) ===
      uncertainty.peMemberId;
}

function collectDimensionIds(rows: JsonArrayRow[], prop: string): string[] {
  return [...new Set(rows.map((row) => getDimensionId(row, prop)))];
}

export function getMemberIndices(
  dimension: DataDimension | undefined,
): MemberIndices | undefined {
  return dimension === undefined ? undefined : {
    name: dimension.name,
    indexById: new Map(dimension.members.map((member, i) => [member.id, i])),
  };
}

// 0, the one position, for a dimension no prop gives.
export function getMemberIndex(
  members: MemberIndices | undefined,
  row: JsonArrayRow,
): number {
  if (members === undefined) {
    return 0;
  }
  const id = getDimensionId(row, members.name);
  const index = members.indexById.get(id);
  if (index === undefined) {
    throw new Error(
      `No member of dimension ${JSON.stringify(members.name)} has id ${
        JSON.stringify(id)
      }`,
    );
  }
  return index;
}

type ChartValuesAndUncertainty = {
  values: ChartValues;
  uncertaintyValues?: ChartUncertaintyValues;
};

type ChartValueCounts = {
  nPanes: number;
  nTiers: number;
  nLanes: number;
  nValues: number;
};

// The series each value axis measures: the second those whose member id its
// data config names, the first every other.
function getSeriesByValueAxis(
  series: DataDimension | undefined,
  secondValueAxis: SecondValueAxisDataConfig | undefined,
): { first: number[]; second: number[] } {
  const assigned = new Set(secondValueAxis?.seriesMemberIds);
  const isAssigned = (i_series: number) =>
    series !== undefined && assigned.has(series.members[i_series].id);
  const indices = getDimensionMembers(series).map((_, i_series) => i_series);
  return {
    first: indices.filter((i_series) => !isAssigned(i_series)),
    second: indices.filter(isAssigned),
  };
}

// A chart's value axes: the first's limits, from the series not assigned to
// the second and the reference lines on it, and the second where its data
// config names a series member.
export function calculateChartValueAxes(
  valuesAndUncertainty: ChartValuesAndUncertainty,
  counts: ChartValueCounts,
  stacked: boolean,
  dimensions: DataDimensions,
  secondValueAxis: SecondValueAxisDataConfig | undefined,
  referenceLines: ReferenceLineDataConfig[] | undefined,
): {
  valueAxisLimits: ChartValueAxisLimits;
  secondValueAxis: SecondValueAxisDataTransformed | undefined;
  firstValueAxisSeriesIndices: number[];
} {
  const { series } = dimensions;
  const { first, second } = getSeriesByValueAxis(series, secondValueAxis);
  return {
    valueAxisLimits: calculateChartValueAxisLimits(
      valuesAndUncertainty,
      counts,
      stacked,
      first,
      referenceLinesOn(referenceLines, "first"),
      dimensions,
    ),
    secondValueAxis: series === undefined || second.length === 0 ? undefined : {
      seriesMemberIds: second.map((i_series) => series.members[i_series].id),
      valueAxisLimits: calculateChartValueAxisLimits(
        valuesAndUncertainty,
        counts,
        stacked,
        second,
        referenceLinesOn(referenceLines, "second"),
        dimensions,
      ),
      axisLabel: secondValueAxis?.axisLabel?.trim(),
    },
    firstValueAxisSeriesIndices: first,
  };
}

export function trimReferenceLineLabels<T extends ReferenceLine>(
  lines: T[] | undefined,
): T[] | undefined {
  return lines?.map((line) =>
    line.label === undefined ? line : { ...line, label: line.label.trim() }
  );
}

export function trimSubChartTexts(
  texts: SubChartTextDataConfig[] | undefined,
): SubChartTextDataConfig[] | undefined {
  return texts?.map((text) => ({ ...text, text: text.text.trim() }));
}

// Per pane, tier and lane, the smallest and largest of the values and bounds
// of the series a value axis measures, stacked values summed by sign at each
// value index, and of the reference lines drawn there; 0 to 1 where they hold
// none.
export function calculateChartValueAxisLimits(
  valuesAndUncertainty: ChartValuesAndUncertainty,
  counts: ChartValueCounts,
  stacked: boolean,
  seriesIndices: number[],
  referenceLines: ReferenceLine[],
  dimensions: SubChartDimensions,
): ChartValueAxisLimits {
  const paneLimits: ChartValueAxisPaneLimits[] = createArray(
    counts.nPanes,
    () => ({
      valueMin: Number.POSITIVE_INFINITY,
      valueMax: Number.NEGATIVE_INFINITY,
      tierLimits: createArray(counts.nTiers, () => ({
        valueMin: Number.POSITIVE_INFINITY,
        valueMax: Number.NEGATIVE_INFINITY,
      })),
      laneLimits: createArray(counts.nLanes, () => ({
        valueMin: Number.POSITIVE_INFINITY,
        valueMax: Number.NEGATIVE_INFINITY,
      })),
    }),
  );

  const boundArrays = valuesAndUncertainty.uncertaintyValues
    ? [
      valuesAndUncertainty.uncertaintyValues.ub,
      valuesAndUncertainty.uncertaintyValues.lb,
    ]
    : [];
  for (let i_pane = 0; i_pane < counts.nPanes; i_pane++) {
    for (let i_tier = 0; i_tier < counts.nTiers; i_tier++) {
      for (let i_lane = 0; i_lane < counts.nLanes; i_lane++) {
        const update = (value: number | undefined) => {
          if (value !== undefined) {
            updateLimits(paneLimits, i_pane, i_tier, i_lane, value);
          }
        };
        const seriesValues =
          valuesAndUncertainty.values[i_pane][i_tier][i_lane];
        if (stacked) {
          for (let i_value = 0; i_value < counts.nValues; i_value++) {
            const stackValues = seriesIndices
              .map((i_series) => seriesValues[i_series][i_value])
              .filter((v): v is number => v !== undefined);
            const bySign = [
              stackValues.filter((v) => v >= 0),
              stackValues.filter((v) => v < 0),
            ];
            for (const ofSign of bySign) {
              if (ofSign.length > 0) {
                update(sum(ofSign));
              }
            }
          }
        } else {
          for (const i_series of seriesIndices) {
            seriesValues[i_series].forEach(update);
          }
        }
        for (const boundArray of boundArrays) {
          for (const i_series of seriesIndices) {
            boundArray[i_pane][i_tier][i_lane][i_series].forEach(update);
          }
        }
        const members = getSubChartMembers(dimensions, {
          i_pane,
          i_tier,
          i_lane,
        });
        for (const line of referenceLines) {
          if (namesSubChart(line, members)) {
            update(line.value);
          }
        }
      }
    }
  }

  // Fallback to 0..1 where a pane/tier/lane had no data.
  for (let i_pane = 0; i_pane < counts.nPanes; i_pane++) {
    const pl = paneLimits[i_pane];
    if (!isFinite(pl.valueMin)) pl.valueMin = 0;
    if (!isFinite(pl.valueMax)) pl.valueMax = 1;
    for (const t of pl.tierLimits) {
      if (!isFinite(t.valueMin)) t.valueMin = 0;
      if (!isFinite(t.valueMax)) t.valueMax = 1;
    }
    for (const l of pl.laneLimits) {
      if (!isFinite(l.valueMin)) l.valueMin = 0;
      if (!isFinite(l.valueMax)) l.valueMax = 1;
    }
  }

  return { paneLimits };
}

function updateLimits(
  paneLimits: ChartValueAxisPaneLimits[],
  i_pane: number,
  i_tier: number,
  i_lane: number,
  value: number,
): void {
  const p = paneLimits[i_pane];
  p.valueMin = Math.min(p.valueMin, value);
  p.valueMax = Math.max(p.valueMax, value);
  p.tierLimits[i_tier].valueMin = Math.min(
    p.tierLimits[i_tier].valueMin,
    value,
  );
  p.tierLimits[i_tier].valueMax = Math.max(
    p.tierLimits[i_tier].valueMax,
    value,
  );
  p.laneLimits[i_lane].valueMin = Math.min(
    p.laneLimits[i_lane].valueMin,
    value,
  );
  p.laneLimits[i_lane].valueMax = Math.max(
    p.laneLimits[i_lane].valueMax,
    value,
  );
}

export function getTierOrLaneKey(
  tierOrLaneDimension: "tier" | "lane",
): "tiers" | "lanes" {
  return tierOrLaneDimension === "lane" ? "lanes" : "tiers";
}

// Effective proportional flags: panes presupposes the tier-or-lane key, so a
// bare { panes: true } turns both on, and the explicit contradiction is the
// proportional-conflict issue.
export function resolveChartProportional(
  proportional: ChartOVOrOHProportional | undefined,
  tierOrLaneKey: "tiers" | "lanes",
): { tiersOrLanes: boolean; panes: boolean } {
  const panes = proportional?.panes === true;
  return {
    tiersOrLanes: proportional?.[tierOrLaneKey] === true || panes,
    panes,
  };
}

// The union of chart-ov's and chart-oh's proportional shapes, as the shared
// transform reads it; each figure's own type holds only its own key.
export type ChartOVOrOHProportional = {
  lanes?: boolean;
  tiers?: boolean;
  panes?: boolean;
};

// Per-pane visible subsets for unbalanced membership, shared by the
// indicator/tier/lane derivations. A dimension member is visible in a pane iff
// ANY cell for it has a defined value OR a defined uncertainty bound (a
// member with bounds but no point estimate must still render its bounds).
// Indices come out in ascending global (storage) order; a value sort then
// reorders the indicator masks via orderVisibleByPane / orderVisibleByPaneTierOrLane.
type PaneValues = ChartValues[number]; // [tier][lane][series][value index]
export type ChartUncertaintyValues = {
  ub: ChartValues;
  lb: ChartValues;
};

function deriveVisibleByPane(
  values: ChartValues,
  uncertaintyValues: ChartUncertaintyValues | undefined,
  n: number,
  memberHasDefined: (paneValues: PaneValues, i: number) => boolean,
): number[][] {
  const valueAndBoundArrays = uncertaintyValues
    ? [values, uncertaintyValues.ub, uncertaintyValues.lb]
    : [values];
  return values.map((_, i_pane) => {
    const visible: number[] = [];
    for (let i = 0; i < n; i++) {
      if (
        valueAndBoundArrays.some((array) => memberHasDefined(array[i_pane], i))
      ) {
        visible.push(i);
      }
    }
    return visible;
  });
}

export function deriveVisibleIndicatorsByPane(
  values: ChartValues,
  uncertaintyValues: ChartUncertaintyValues | undefined,
  nIndicators: number,
): number[][] {
  return deriveVisibleByPane(
    values,
    uncertaintyValues,
    nIndicators,
    (paneValues, i_indicator) =>
      paneValues.some((tier) =>
        tier.some((lane) =>
          lane.some((series) => series[i_indicator] !== undefined)
        )
      ),
  );
}

// Per-(pane, tier or lane) visible indicator subsets for proportional tier-or-lane layout.
// The tier-or-lane dimension is the categorical direction: tiers on ChartOH, lanes
// on ChartOV. Visibility unions across the value-direction dim + series
// (lanes+series per tier on OH; tiers+series per lane on OV), scanning
// values AND bounds — same rule as the per-pane masks. Returned arrays are
// indexed [pane][GLOBAL tier-or-lane index][visible global indicator indices]; a
// tier or lane with no data in a pane gets [] and is dropped for that pane by the
// geometry (never asserted against — it is legitimate data). Indices come out
// in storage order; a value sort reorders them via orderVisibleByPaneTierOrLane.
export function deriveVisibleIndicatorsByPaneTierOrLane(
  values: ChartValues,
  uncertaintyValues: ChartUncertaintyValues | undefined,
  nIndicators: number,
  tierOrLaneDimension: "tier" | "lane",
): number[][][] {
  const valueAndBoundArrays = uncertaintyValues
    ? [values, uncertaintyValues.ub, uncertaintyValues.lb]
    : [values];
  return values.map((paneValues, i_pane) => {
    const nTiersOrLanes = tierOrLaneDimension === "tier"
      ? paneValues.length
      : (paneValues[0]?.length ?? 0);
    const tiersOrLanes: number[][] = [];
    for (let i_tierOrLane = 0; i_tierOrLane < nTiersOrLanes; i_tierOrLane++) {
      const visible: number[] = [];
      for (let i = 0; i < nIndicators; i++) {
        const hasDefined = valueAndBoundArrays.some((array) => {
          if (tierOrLaneDimension === "tier") {
            return array[i_pane][i_tierOrLane].some((lane) =>
              lane.some((series) => series[i] !== undefined)
            );
          }
          return array[i_pane].some((tier) =>
            tier[i_tierOrLane].some((series) => series[i] !== undefined)
          );
        });
        if (hasDefined) {
          visible.push(i);
        }
      }
      tiersOrLanes.push(visible);
    }
    return tiersOrLanes;
  });
}

export type ValueSortDirection = "ascending" | "descending";

export type ValueSort = ValueSortDirection | "none";

// Stable, so ties keep the order the mask arrived in (storage order). The
// blank indicator follows every named one whatever its value.
function orderByKey(
  visible: number[],
  indicators: DimensionMember[],
  key: (i: number) => number,
  direction: ValueSortDirection,
): number[] {
  const sign = direction === "descending" ? -1 : 1;
  return [...visible].sort((a, b) =>
    compareBlankLast(indicators[a], indicators[b]) || sign * (key(a) - key(b))
  );
}

function sumDefined(
  cells: (number | undefined)[][],
  seriesIndices: number[],
  i: number,
): number {
  return seriesIndices.reduce(
    (acc, i_series) => acc + (cells[i_series][i] ?? 0),
    0,
  );
}

// A value sort keys on the sum over the first value axis's series and every
// tier-or-lane member (lanes on OV, tiers on OH: the members that share one
// scale), at member 0 of the value-direction dimension, whose members carry
// their own limits and so cannot be summed; the second value axis's series
// are in other units. The sort is a presentation order on the masks; storage
// and the members keep sort.indicator order.
export function orderVisibleByPane(
  visibleByPane: number[][],
  values: ChartValues,
  seriesIndices: number[],
  indicators: DimensionMember[],
  tierOrLaneDimension: "tier" | "lane",
  direction: ValueSortDirection | undefined,
): number[][] {
  if (direction === undefined) {
    return visibleByPane;
  }
  return visibleByPane.map((visible, i_pane) => {
    const paneValues = values[i_pane];
    const tierOrLaneCells = tierOrLaneDimension === "lane"
      ? paneValues[0]
      : paneValues.map((tier) => tier[0]);
    return orderByKey(
      visible,
      indicators,
      (i) =>
        tierOrLaneCells.reduce(
          (acc, cells) => acc + sumDefined(cells, seriesIndices, i),
          0,
        ),
      direction,
    );
  });
}

export function orderVisibleByPaneTierOrLane(
  visibleByPaneTierOrLane: number[][][],
  values: ChartValues,
  seriesIndices: number[],
  indicators: DimensionMember[],
  tierOrLaneDimension: "tier" | "lane",
  direction: ValueSortDirection | undefined,
): number[][][] {
  if (direction === undefined) {
    return visibleByPaneTierOrLane;
  }
  return visibleByPaneTierOrLane.map((tiersOrLanes, i_pane) =>
    tiersOrLanes.map((visible, i_tierOrLane) => {
      const cells = tierOrLaneDimension === "lane"
        ? values[i_pane][0][i_tierOrLane]
        : values[i_pane][i_tierOrLane][0];
      return orderByKey(
        visible,
        indicators,
        (i) => sumDefined(cells, seriesIndices, i),
        direction,
      );
    })
  );
}

export function deriveVisibleTiersByPane(
  values: ChartValues,
  uncertaintyValues: ChartUncertaintyValues | undefined,
  nTiers: number,
): number[][] {
  return deriveVisibleByPane(
    values,
    uncertaintyValues,
    nTiers,
    (paneValues, i_tier) =>
      paneValues[i_tier].some((lane) =>
        lane.some((series) => series.some((v) => v !== undefined))
      ),
  );
}

export function deriveVisibleLanesByPane(
  values: ChartValues,
  uncertaintyValues: ChartUncertaintyValues | undefined,
  nLanes: number,
): number[][] {
  return deriveVisibleByPane(
    values,
    uncertaintyValues,
    nLanes,
    (paneValues, i_lane) =>
      paneValues.some((tier) =>
        tier[i_lane].some((series) => series.some((v) => v !== undefined))
      ),
  );
}

export type DataDimensions = {
  series: DataDimension | undefined;
  lane: DataDimension | undefined;
  tier: DataDimension | undefined;
  pane: DataDimension | undefined;
};

export type ChartValues = (number | undefined)[][][][][]; // [pane][tier][lane][series][value index]

export function createEmptyChartValues(
  nPanes: number,
  nTiers: number,
  nLanes: number,
  nSerieses: number,
  nValues: number,
): ChartValues {
  return createArray(
    nPanes,
    () =>
      createArray(
        nTiers,
        () =>
          createArray(nLanes, () =>
            createArray(nSerieses, () =>
              createArray(nValues, () => undefined))),
      ),
  );
}

// Each place takes one row's cell: the data config's check refuses two rows
// for one value before any fill.
export function fillValues(
  values: ChartValues,
  rows: JsonArrayRow[],
  column: string,
  dimensions: DataDimensions,
  getValueIndex: (row: JsonArrayRow) => number,
): void {
  const pane = getMemberIndices(dimensions.pane);
  const tier = getMemberIndices(dimensions.tier);
  const lane = getMemberIndices(dimensions.lane);
  const series = getMemberIndices(dimensions.series);
  for (const row of rows) {
    values[getMemberIndex(pane, row)][getMemberIndex(tier, row)][
      getMemberIndex(lane, row)
    ][getMemberIndex(series, row)][getValueIndex(row)] =
      getValidNumberOrUndefined(row[column]);
  }
}

export function buildValuesAndUncertaintyValues(
  rows: JsonArrayRow[],
  valueProp: string,
  uncertainty: UncertaintyConfig | undefined,
  dimensions: DataDimensions,
  nValues: number,
  getValueIndex: (row: JsonArrayRow) => number,
): {
  values: ChartValues;
  uncertaintyValues: ChartUncertaintyValues | undefined;
} {
  const nPanes = getDimensionMembers(dimensions.pane).length;
  const nTiers = getDimensionMembers(dimensions.tier).length;
  const nLanes = getDimensionMembers(dimensions.lane).length;
  const nSerieses = getDimensionMembers(dimensions.series).length;
  const buildValues = (
    valueRows: JsonArrayRow[],
    column: string,
  ): ChartValues => {
    const built = createEmptyChartValues(
      nPanes,
      nTiers,
      nLanes,
      nSerieses,
      nValues,
    );
    fillValues(built, valueRows, column, dimensions, getValueIndex);
    return built;
  };
  const values = buildValues(
    rows.filter((row) => isPointEstimateRow(row, uncertainty)),
    valueProp,
  );
  if (uncertainty === undefined) {
    return { values, uncertaintyValues: undefined };
  }
  if (!isRowBasedUncertainty(uncertainty)) {
    return {
      values,
      uncertaintyValues: {
        ub: buildValues(rows, uncertainty.ubProp),
        lb: buildValues(rows, uncertainty.lbProp),
      },
    };
  }
  const rowsOf = (memberId: string) =>
    rows.filter((row) =>
      getUncertaintyMemberId(row, uncertainty.uncertaintyProp) === memberId
    );
  return {
    values,
    uncertaintyValues: {
      ub: buildValues(rowsOf(uncertainty.ubMemberId), valueProp),
      lb: buildValues(rowsOf(uncertainty.lbMemberId), valueProp),
    },
  };
}
