// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildSecondValueAxisConfig,
  type ContentStyleMemo,
  measureChart,
  type MeasuredChartLayout,
  type MergedChartOVStyle,
  type PaneGrid,
  type RectCoordsDims,
  referenceLinesOn,
  type RenderContext,
  type SimplifiedChartConfig,
} from "../deps.ts";
import { resolveChartOVStyleAndData } from "./get_size_info.ts";
import type { ChartOVDataTransformed, ChartOVInputs } from "../types.ts";

export function measureChartOV(
  rc: RenderContext,
  bodyRcd: RectCoordsDims,
  inputs: ChartOVInputs,
  paneGrid: PaneGrid,
  fitScale: number | undefined,
  transformedData: ChartOVDataTransformed,
  // Skip content-primitive generation (probe-only); see measurePane.
  layoutOnly?: boolean,
  contentStyleMemo?: ContentStyleMemo,
): MeasuredChartLayout<ChartOVDataTransformed, MergedChartOVStyle> {
  const { customFigureStyle, mergedStyle } = resolveChartOVStyleAndData(
    inputs,
    fitScale,
    transformedData,
  );

  const config: SimplifiedChartConfig<
    ChartOVDataTransformed,
    MergedChartOVStyle
  > = {
    customFigureStyle,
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
      visibleLanesByPane: transformedData.visibleLanesByPane,
      visibleIndicatorsByPaneTierOrLane:
        transformedData.visibleIndicatorsByPaneLane,
      proportionalPanes: transformedData.proportionalPanes,
    },
    axes: {
      kind: "category-and-value",
      orientation: "vertical",
      x: {
        type: "text",
        indicatorMembers: transformedData.indicator.members,
        axisStyle: mergedStyle.xTextAxis,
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
