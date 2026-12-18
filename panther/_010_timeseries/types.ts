// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ChartUncertaintyValues,
  ChartValueAxisLimits,
  ChartValues,
  DataDimension,
  FigureInputsBase,
  FiscalYearRule,
  JsonArray,
  MeasuredChartBase,
  MemberSortConfig,
  MergedTimeseriesStyle,
  PeriodType,
  ReferenceLineDataConfig,
  SecondValueAxisDataConfig,
  SecondValueAxisDataTransformed,
  SubChartTextDataConfig,
  UncertaintyConfig,
  UnpivotConfig,
} from "./deps.ts";

export type TimeseriesInputs = FigureInputsBase & {
  figureType: "timeseries";
  data: TimeseriesData;
};

export type TimeseriesData = TimeseriesDataJson | TimeseriesDataTransformed;

////////////////
//            //
//    Json    //
//            //
////////////////

export type TimeseriesDataJson = {
  jsonArray: JsonArray;
  jsonDataConfig: TimeseriesJsonDataConfig;
};

export type TimeseriesJsonDataConfig = {
  unpivot?: UnpivotConfig;
  valueProp: string;
  periodProp: string;
  periodType: PeriodType;
  // The rule the periods are fiscal values under: quarters or years whose
  // year is the named fiscal year and whose quarter is the fiscal quarter.
  fiscalYear?: FiscalYearRule;
  seriesProp?: string;
  laneProp?: string;
  tierProp?: string;
  paneProp?: string;
  uncertainty?: UncertaintyConfig;
  //
  labelReplacements?: Record<string, string>;
  sort?: {
    series?: MemberSortConfig;
    lane?: MemberSortConfig;
    tier?: MemberSortConfig;
    pane?: MemberSortConfig;
  };
  yValueAxisLabel?: string;
  secondValueAxis?: SecondValueAxisDataConfig;
  referenceLines?: ReferenceLineDataConfig[];
  subChartTexts?: SubChartTextDataConfig[];
};

///////////////////////
//                   //
//    Transformed    //
//                   //
///////////////////////

export type TimeseriesDataTransformed = {
  isTransformed: true;
  // The period dimension: its name and the time points it spans, from timeMin.
  period: {
    name: string;
    periodType: PeriodType;
    fiscalYear?: FiscalYearRule;
    timeMin: number;
    nTimePoints: number;
    nBlankRows: number; // rows left off the plot because their period is blank
  };
  // One dimension per prop given; with no prop there is none, and values are
  // one member long there.
  series?: DataDimension;
  lane?: DataDimension;
  tier?: DataDimension;
  pane?: DataDimension;
  values: ChartValues;
  uncertaintyValues?: ChartUncertaintyValues;
  valueAxisLimits: ChartValueAxisLimits;
  yValueAxisLabel?: string;
  secondValueAxis?: SecondValueAxisDataTransformed;
  referenceLines?: ReferenceLineDataConfig[];
  subChartTexts?: SubChartTextDataConfig[];
};

///////////////////////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////

export function isTimeseriesDataJson(
  d: TimeseriesData,
): d is TimeseriesDataJson {
  return (d as TimeseriesDataJson).jsonArray !== undefined;
}

export function isTimeseriesDataTransformed(
  d: TimeseriesData,
): d is TimeseriesDataTransformed {
  return (d as TimeseriesDataTransformed).isTransformed === true;
}

export type MeasuredTimeseries = MeasuredChartBase<
  TimeseriesInputs,
  TimeseriesDataTransformed,
  MergedTimeseriesStyle
>;
