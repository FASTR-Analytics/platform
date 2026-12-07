// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCategoryAndValueLegendSeries,
  buildSecondValueAxisConfig,
  type ContentStyleMemo,
  measureChart,
  type MergedChartOHStyle,
  type PaneGrid,
  type RectCoordsDims,
  referenceLinesOn,
  type RenderContext,
  type SimplifiedChartConfig,
} from "../deps.ts";
import { resolveChartOHStyleAndData } from "./get_size_info.ts";
import type {
  ChartOHDataTransformed,
  ChartOHInputs,
  MeasuredChartOH,
} from "../types.ts";

export function measureChartOH(
  rc: RenderContext,
  rcdWithSurrounds: RectCoordsDims,
  inputs: ChartOHInputs,
  paneGrid: PaneGrid,
  fitScale: number | undefined,
  transformedData: ChartOHDataTransformed,
  // Skip content-primitive generation (probe-only); see measurePane.
  layoutOnly?: boolean,
  contentStyleMemo?: ContentStyleMemo,
): Omit<MeasuredChartOH, "fitReport" | "floorOverflowCauses"> {
  const { mergedStyle } = resolveChartOHStyleAndData(
    inputs,
    fitScale,
    transformedData,
  );

  const config: SimplifiedChartConfig<
    ChartOHDataTransformed,
    MergedChartOHStyle
  > = {
    mergedStyle,
    transformedData,
    dataDimensions: {
      pane: transformedData.pane,
      tier: transformedData.tier,
      lane: transformedData.lane,
      series: transformedData.series,
      indicator: transformedData.indicator,
    },
    masks: {
      visibleIndicatorsByPane: transformedData.visibleIndicatorsByPane,
      visibleTiersByPane: transformedData.visibleTiersByPane,
      visibleIndicatorsByPaneTierOrLane:
        transformedData.visibleIndicatorsByPaneTier,
      proportionalPanes: transformedData.proportionalPanes,
    },
    axes: {
      kind: "category-and-value",
      orientation: "horizontal",
      x: {
        type: "value",
        axisStyle: mergedStyle.xValueAxis,
        axisData: transformedData.valueAxisLimits,
        axisLabel: transformedData.xValueAxisLabel,
        referenceLines: referenceLinesOn(
          transformedData.referenceLines,
          "first",
        ),
      },
      y: {
        type: "text",
        indicatorMembers: transformedData.indicator.members,
        axisStyle: mergedStyle.yTextAxis,
      },
      secondX: buildSecondValueAxisConfig(
        transformedData.secondValueAxis,
        mergedStyle.secondValueAxis,
        transformedData.referenceLines,
      ),
    },
    subChartTexts: transformedData.subChartTexts,
    legendSeries: buildCategoryAndValueLegendSeries(
      mergedStyle.content,
      transformedData,
    ),
    paneGrid,
    contentStyleMemo,
  };

  return measureChart(
    rc,
    rcdWithSurrounds,
    inputs,
    config,
    fitScale,
    layoutOnly,
  );
}
