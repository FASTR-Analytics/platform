// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { z } from "./deps.ts";
import type {
  TimeseriesData,
  TimeseriesDataJson,
  TimeseriesDataTransformed,
  TimeseriesJsonDataConfig,
} from "./deps.ts";
import {
  CHART_LIMITS_LENGTH_MESSAGE,
  chartLimitsMatchMembers,
  type Conforms,
  SECOND_VALUE_AXIS_SERIES_MESSAGE,
  secondValueAxisAssignsSomeSeries,
  zChartUncertaintyValues,
  zChartValueAxisLimits,
  zChartValues,
  zDataDimension,
  zFiscalYearRule,
  zJsonArray,
  zMemberSortConfig,
  zPeriodType,
  zReferenceLineDataConfig,
  zSecondValueAxisDataConfig,
  zSecondValueAxisDataTransformed,
  zSubChartTextDataConfig,
  zUncertaintyConfig,
  zUnpivotConfig,
} from "./shared.ts";

export const zTimeseriesJsonDataConfig = z.object({
  unpivot: zUnpivotConfig.optional(),
  valueProp: z.string(),
  periodProp: z.string(),
  periodType: zPeriodType,
  fiscalYear: zFiscalYearRule.optional(),
  seriesProp: z.string().optional(),
  laneProp: z.string().optional(),
  tierProp: z.string().optional(),
  paneProp: z.string().optional(),
  uncertainty: zUncertaintyConfig.optional(),
  labelReplacements: z.record(z.string(), z.string()).optional(),
  sort: z
    .object({
      series: zMemberSortConfig.optional(),
      lane: zMemberSortConfig.optional(),
      tier: zMemberSortConfig.optional(),
      pane: zMemberSortConfig.optional(),
    })
    .optional(),
  yValueAxisLabel: z.string().optional(),
  secondValueAxis: zSecondValueAxisDataConfig.optional(),
  referenceLines: z.array(zReferenceLineDataConfig).optional(),
  subChartTexts: z.array(zSubChartTextDataConfig).optional(),
});
const _zTimeseriesJsonDataConfigConforms: Conforms<
  z.infer<typeof zTimeseriesJsonDataConfig>,
  TimeseriesJsonDataConfig
> = true;

export const zTimeseriesDataJson = z.object({
  jsonArray: zJsonArray,
  jsonDataConfig: zTimeseriesJsonDataConfig,
});
const _zTimeseriesDataJsonConforms: Conforms<
  z.infer<typeof zTimeseriesDataJson>,
  TimeseriesDataJson
> = true;

const zTimeseriesDataTransformedObject = z.object({
  isTransformed: z.literal(true),
  period: z.object({
    name: z.string(),
    periodType: zPeriodType,
    fiscalYear: zFiscalYearRule.optional(),
    timeMin: z.number(),
    nTimePoints: z.number(),
    nBlankRows: z.number(),
  }),
  series: zDataDimension.optional(),
  lane: zDataDimension.optional(),
  tier: zDataDimension.optional(),
  pane: zDataDimension.optional(),
  values: zChartValues,
  uncertaintyValues: zChartUncertaintyValues.optional(),
  valueAxisLimits: zChartValueAxisLimits,
  yValueAxisLabel: z.string().optional(),
  secondValueAxis: zSecondValueAxisDataTransformed.optional(),
  referenceLines: z.array(zReferenceLineDataConfig).optional(),
  subChartTexts: z.array(zSubChartTextDataConfig).optional(),
});
const _zTimeseriesDataTransformedConforms: Conforms<
  z.infer<typeof zTimeseriesDataTransformedObject>,
  TimeseriesDataTransformed
> = true;

export const zTimeseriesDataTransformed: z.ZodType<TimeseriesDataTransformed> =
  zTimeseriesDataTransformedObject
    .refine(chartLimitsMatchMembers, CHART_LIMITS_LENGTH_MESSAGE)
    .refine(secondValueAxisAssignsSomeSeries, SECOND_VALUE_AXIS_SERIES_MESSAGE);

export const zTimeseriesData: z.ZodType<TimeseriesData> = z.union([
  zTimeseriesDataJson,
  zTimeseriesDataTransformed,
]);
