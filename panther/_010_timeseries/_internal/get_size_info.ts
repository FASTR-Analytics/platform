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
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinXPeriodAxisHeight,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  estimateXPeriodAxisTickLabelHeight,
  getDimensionMembers,
  paneAxisSides,
  periodAxisTickPlacement,
  type RenderContext,
  resolveChartStyleAndData,
  resolveDefaultLegend,
  tierHeadersStandAbove,
} from "../deps.ts";
import { getTimeseriesDataTransformed } from "../get_timeseries_data.ts";
import type { TimeseriesDataTransformed, TimeseriesInputs } from "../types.ts";

export function resolveTimeseriesStyleAndData(
  inputs: TimeseriesInputs,
  fitScale?: number,
  data?: TimeseriesDataTransformed,
) {
  return resolveChartStyleAndData(
    inputs,
    (cs) => cs.getMergedTimeseriesStyle(),
    (d, ms) =>
      getTimeseriesDataTransformed(
        d,
        ms.content.bars.stacking === "stacked",
        ms.xPeriodAxis.calendar,
      ),
    fitScale,
    data,
  );
}

export function getTimeseriesComponentSizes(
  rc: RenderContext,
  inputs: TimeseriesInputs,
  data: TimeseriesDataTransformed,
  scale?: number,
): ChartComponentSizes {
  const { customFigureStyle: cs, mergedStyle: ms } =
    resolveTimeseriesStyleAndData(inputs, scale, data);

  const axes = {
    kind: "category-and-value",
    orientation: "vertical",
    secondY: data.secondValueAxis,
  } as const;
  const minSubChartWidth = calculateTimeseriesMinSubChartWidth(
    data.period.nTimePoints,
    estimateXPeriodAxisTickLabelHeight(rc, ms.xPeriodAxis),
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
    xAxesHeight: estimateMinXPeriodAxisHeight(rc, ms.xPeriodAxis, ms.grid),
    paneHeaderHeight: estimateChartHeaderHeight(rc, ms.text.paneHeaders),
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
    subChartOuterInsets: calculateSubChartOuterInsets(ms, axes),
    resolvedLegendLabels,
    legendSeries,
    axisSides: paneAxisSides(
      ms,
      axes,
      tierHeadersStandAbove(ms, data.tier, data.lane),
    ),
    categoryAxis: {
      tickPlacement: periodAxisTickPlacement(
        data.period.periodType,
        ms.xPeriodAxis.forceSideTicksWhenYear,
      ),
      along: "width",
    },
  };
}
