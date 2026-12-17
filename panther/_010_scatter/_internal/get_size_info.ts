// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildScatterLegendSeries,
  calculateMinSubChartHeight,
  calculateMinSubChartWidth,
  calculateSubChartOuterInsets,
  type ChartComponentSizes,
  CustomFigureStyle,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinYValueAxisWidth,
  estimateTierHeaderAndLabelGapWidth,
  getDimensionMembers,
  measureXValueAxisHeight,
  paneAxisSides,
  type RenderContext,
  resolveDefaultLegend,
  tierHeadersStandAbove,
} from "../deps.ts";
import type { ScatterDataTransformed, ScatterInputs } from "../types.ts";

export function getScatterComponentSizes(
  rc: RenderContext,
  inputs: ScatterInputs,
  data: ScatterDataTransformed,
  scale?: number,
): ChartComponentSizes {
  const cs = new CustomFigureStyle(
    inputs.style,
    scale,
    inputs.autofitSurrounds,
  );
  const ms = cs.getMergedScatterStyle();
  const resolvedLegendLabels = resolveDefaultLegend(
    inputs.legend,
    data.series,
  );
  const legendSeries = buildScatterLegendSeries(ms.content, data);
  const minSubChartWidth = calculateMinSubChartWidth(rc, ms.xValueAxis, [
    { axisLabel: data.xValueAxisLabel, axisStyle: ms.xValueAxis },
  ]);
  const minSubChartHeight = calculateMinSubChartHeight(rc, ms.yValueAxis, [
    { axisLabel: data.yValueAxisLabel, axisStyle: ms.yValueAxis },
  ]);
  return {
    customFigureStyle: cs,
    mergedStyle: ms,
    nLanes: getDimensionMembers(data.lane).length,
    nTiers: getDimensionMembers(data.tier).length,
    nPanes: getDimensionMembers(data.pane).length,
    minSubChartWidth,
    minSubChartHeight,
    xAxesHeight: measureXValueAxisHeight(
      rc,
      data.xValueAxisLabel,
      ms.xValueAxis,
      ms.grid,
      minSubChartWidth,
    ),
    paneHeaderHeight: estimateChartHeaderHeight(rc, ms.text.paneHeaders),
    minYAxesWidth: estimateMinYValueAxisWidth(
      rc,
      data.yValueAxisLabel,
      ms.yValueAxis,
      ms.grid,
      estimateTierHeaderAndLabelGapWidth(rc, data.tier, data.lane, ms),
      "first",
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
      kind: "value-and-value",
    }),
    resolvedLegendLabels,
    legendSeries,
    axisSides: paneAxisSides(
      ms,
      { kind: "value-and-value" },
      tierHeadersStandAbove(ms, data.tier, data.lane),
    ),
  };
}
