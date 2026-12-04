// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCategoryAndValueLegendSeries,
  calculateMinSubChartHeight,
  calculateSubChartOuterInsets,
  calculateTimeseriesMinSubChartWidth,
  type ChartComponentSizes,
  CustomFigureStyle,
  estimateMinSurroundsWidth,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  getDimensionMembers,
  PANE_HEADER_SAMPLE_MAX_W,
  type RenderContext,
  resolveDefaultLegend,
  SIZING_SAMPLE,
} from "../deps.ts";
import { getTimeseriesDataTransformed } from "../get_timeseries_data.ts";
import type { TimeseriesDataTransformed, TimeseriesInputs } from "../types.ts";

export function getTimeseriesSizingData(
  inputs: TimeseriesInputs,
): TimeseriesDataTransformed {
  const stacked =
    new CustomFigureStyle(inputs.style).getMergedTimeseriesStyle().content.bars
      .stacking === "stacked";
  return getTimeseriesDataTransformed(inputs.data, stacked);
}

export function getTimeseriesComponentSizes(
  rc: RenderContext,
  inputs: TimeseriesInputs,
  data: TimeseriesDataTransformed,
  scale?: number,
): ChartComponentSizes {
  const cs = new CustomFigureStyle(
    inputs.style,
    scale,
    inputs.autofitSurrounds,
  );
  const ms = cs.getMergedTimeseriesStyle();

  const xAxisTickH = rc
    .mText(
      SIZING_SAMPLE.periodTick,
      ms.xPeriodAxis.text.xPeriodAxisTickLabels,
      Infinity,
    )
    .dims.h();
  const xAxisHeight = ms.grid.axisStrokeWidth +
    xAxisTickH +
    ms.xPeriodAxis.periodLabelLargeTopPadding;

  const paneHeaderHeight = rc
    .mText(
      SIZING_SAMPLE.paneHeader,
      ms.text.paneHeaders,
      PANE_HEADER_SAMPLE_MAX_W,
    )
    .dims.h();

  const minSubChartWidth = calculateTimeseriesMinSubChartWidth(
    data.period.nTimePoints,
    xAxisTickH,
  );

  const resolvedLegendLabels = resolveDefaultLegend(
    inputs.legend,
    data.series,
  );
  const legendSeries = buildCategoryAndValueLegendSeries(ms.content, data);
  const minSubChartHeight = calculateMinSubChartHeight(rc, ms.yValueAxis, [
    { axisLabel: data.yValueAxisLabel, axisStyle: ms.yValueAxis },
    {
      axisLabel: data.secondValueAxis?.axisLabel,
      axisStyle: ms.secondValueAxis,
    },
  ]);

  return {
    customFigureStyle: cs,
    mergedStyle: ms,
    nLanes: getDimensionMembers(data.lane).length,
    nTiers: getDimensionMembers(data.tier).length,
    nPanes: getDimensionMembers(data.pane).length,
    minSubChartWidth,
    minSubChartHeight,
    xAxesHeight: xAxisHeight,
    paneHeaderHeight,
    minYAxesWidth: estimateMinYValueAxesWidth(
      rc,
      data.yValueAxisLabel,
      data.secondValueAxis,
      ms,
      estimateTierHeaderAndLabelGapWidth(rc, data.tier, data.lane, ms),
      minSubChartHeight,
    ),
    surroundsMinWidth: estimateMinSurroundsWidth(
      rc,
      cs,
      inputs.title,
      inputs.subtitle,
      inputs.footnote,
      resolvedLegendLabels,
      legendSeries,
    ),
    subChartOuterInsets: calculateSubChartOuterInsets(ms, {
      kind: "category-and-value",
      orientation: "vertical",
      secondY: data.secondValueAxis,
    }),
    resolvedLegendLabels,
    legendSeries,
  };
}
