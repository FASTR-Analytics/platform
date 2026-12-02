// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assert,
  buildDataDimension,
  calculateChartValueAxes,
  createEmptyChartValues,
  type DataDimensions,
  fillValues,
  getDimensionMembers,
  getReadRowsOrThrow,
  getTimeFromPeriodId,
  getUncertaintyMemberId,
  getUncertaintyValues,
  isRowBasedUncertainty,
  type JsonArray,
  type JsonArrayRow,
  type MemberSortConfig,
  trimReferenceLineLabels,
  trimSubChartTexts,
} from "./deps.ts";
import {
  getTimeseriesReadRowsCheck,
  hasBlankPeriod,
} from "./timeseries_data_config_issues.ts";
import {
  isTimeseriesDataJson,
  isTimeseriesDataTransformed,
  type TimeseriesData,
  type TimeseriesDataTransformed,
  type TimeseriesJsonDataConfig,
} from "./types.ts";

export function getTimeseriesDataTransformed(
  d: TimeseriesData,
  stacked: boolean,
): TimeseriesDataTransformed {
  if (isTimeseriesDataTransformed(d)) {
    return d;
  }

  if (isTimeseriesDataJson(d)) {
    return getTimeseriesDataJsonTransformed(
      d.jsonArray,
      d.jsonDataConfig,
      stacked,
    );
  }

  // TypeScript exhaustiveness check
  const _exhaustive: never = d;
  throw new Error(`Unhandled timeseries data type: ${_exhaustive}`);
}

export function getTimeseriesDataJsonTransformed(
  jsonArray: JsonArray,
  jsonDataConfig: TimeseriesJsonDataConfig,
  stacked: boolean,
): TimeseriesDataTransformed {
  const {
    valueProp,
    periodProp,
    periodType,
    seriesProp,
    laneProp,
    tierProp,
    paneProp,
    uncertainty,
    labelReplacements,
    sort,
  } = jsonDataConfig;

  const { rows } = getReadRowsOrThrow(
    getTimeseriesReadRowsCheck({ jsonArray, jsonDataConfig }),
  );

  const isPointEstimate = (row: JsonArrayRow) =>
    !uncertainty || !isRowBasedUncertainty(uncertainty) ||
    getUncertaintyMemberId(row, uncertainty.uncertaintyProp) ===
      uncertainty.peMemberId;
  // A given row is counted once, however many made rows it gives.
  const nBlankRows = new Set(
    rows.filter(({ row }) =>
      hasBlankPeriod(row, periodProp) && isPointEstimate(row)
    ).map(({ index }) => index),
  ).size;

  const placedRows = rows.map(({ row }) => row).filter((row) =>
    !hasBlankPeriod(row, periodProp)
  );

  const buildDimension = (
    prop: string | undefined,
    sortConfig?: MemberSortConfig,
  ) => buildDataDimension(placedRows, prop, labelReplacements, sortConfig);
  const series = buildDimension(seriesProp, sort?.series);
  const lane = buildDimension(laneProp, sort?.lane);
  const tier = buildDimension(tierProp, sort?.tier);
  const pane = buildDimension(paneProp, sort?.pane);

  // Every row with a period, bounds included, so a bound row at a period no
  // point estimate holds still has a time point.
  const times = placedRows.map((row) =>
    getTimeFromPeriodId(Number(row[periodProp]), periodType)
  );
  const timeMin = times.reduce((a, b) => Math.min(a, b), Infinity);
  const nTimePoints = times.reduce((a, b) => Math.max(a, b), -Infinity) -
    timeMin + 1;
  assert(nTimePoints >= 1);

  const nPanes = getDimensionMembers(pane).length;
  const nTiers = getDimensionMembers(tier).length;
  const nLanes = getDimensionMembers(lane).length;
  const nSerieses = getDimensionMembers(series).length;
  const createValues = () =>
    createEmptyChartValues(nPanes, nTiers, nLanes, nSerieses, nTimePoints);
  const dimensions: DataDimensions = { series, lane, tier, pane };
  const getTimeIndex = (row: JsonArrayRow) => {
    const i_time = getTimeFromPeriodId(Number(row[periodProp]), periodType) -
      timeMin;
    assert(i_time >= 0);
    return i_time;
  };

  const values = createValues();
  fillValues(
    values,
    placedRows.filter(isPointEstimate),
    valueProp,
    dimensions,
    getTimeIndex,
  );
  const uncertaintyValues = uncertainty === undefined
    ? undefined
    : getUncertaintyValues(
      placedRows,
      uncertainty,
      valueProp,
      createValues,
      dimensions,
      getTimeIndex,
    );

  const valueAxes = calculateChartValueAxes(
    { values, uncertaintyValues },
    { nPanes, nTiers, nLanes, nValues: nTimePoints },
    stacked,
    dimensions,
    jsonDataConfig.secondValueAxis,
    jsonDataConfig.referenceLines,
  );

  return {
    isTransformed: true,
    period: {
      name: periodProp,
      periodType,
      timeMin,
      nTimePoints,
      nBlankRows,
    },
    series,
    lane,
    tier,
    pane,
    values,
    uncertaintyValues,
    valueAxisLimits: valueAxes.valueAxisLimits,
    secondValueAxis: valueAxes.secondValueAxis,
    yValueAxisLabel: jsonDataConfig.yValueAxisLabel?.trim(),
    referenceLines: trimReferenceLineLabels(jsonDataConfig.referenceLines),
    subChartTexts: trimSubChartTexts(jsonDataConfig.subChartTexts),
  };
}
