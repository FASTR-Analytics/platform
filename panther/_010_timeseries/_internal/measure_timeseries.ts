// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildSecondValueAxisConfig,
  type ContentStyleMemo,
  measureChart,
  type MeasuredChartLayout,
  type MergedTimeseriesStyle,
  type PaneGrid,
  type RectCoordsDims,
  referenceLinesOn,
  type RenderContext,
  type SimplifiedChartConfig,
} from "../deps.ts";
import { resolveTimeseriesStyleAndData } from "./get_size_info.ts";
import type { TimeseriesDataTransformed, TimeseriesInputs } from "../types.ts";

export function measureTimeseries(
  rc: RenderContext,
  bodyRcd: RectCoordsDims,
  inputs: TimeseriesInputs,
  paneGrid: PaneGrid,
  fitScale: number | undefined,
  transformedData: TimeseriesDataTransformed,
  // Skip content-primitive generation (probe-only); see measurePane.
  layoutOnly?: boolean,
  contentStyleMemo?: ContentStyleMemo,
): MeasuredChartLayout<TimeseriesDataTransformed, MergedTimeseriesStyle> {
  const { customFigureStyle, mergedStyle } = resolveTimeseriesStyleAndData(
    inputs,
    fitScale,
    transformedData,
  );

  const config: SimplifiedChartConfig<
    TimeseriesDataTransformed,
    MergedTimeseriesStyle
  > = {
    customFigureStyle,
    mergedStyle,
    transformedData,
    dataDimensions: {
      pane: transformedData.pane,
      tier: transformedData.tier,
      lane: transformedData.lane,
      series: transformedData.series,
    },
    axes: {
      kind: "category-and-value",
      orientation: "vertical",
      x: {
        type: "period",
        dimension: transformedData.period.name,
        periodType: transformedData.period.periodType,
        fiscalYear: transformedData.period.fiscalYear,
        nTimePoints: transformedData.period.nTimePoints,
        timeMin: transformedData.period.timeMin,
        axisStyle: mergedStyle.xPeriodAxis,
      },
      y: {
        type: "value",
        axisStyle: mergedStyle.yValueAxis,
        axisData: transformedData.valueAxisLimits,
        axisLabel: transformedData.yValueAxisLabel,
        referenceLines: referenceLinesOn(
          transformedData.referenceLines,
          "first",
        ),
      },
      secondY: buildSecondValueAxisConfig(
        transformedData.secondValueAxis,
        mergedStyle.secondValueAxis,
        transformedData.referenceLines,
      ),
    },
    subChartTexts: transformedData.subChartTexts,
    paneGrid,
    contentStyleMemo,
  };

  return measureChart(rc, bodyRcd, config, layoutOnly);
}
