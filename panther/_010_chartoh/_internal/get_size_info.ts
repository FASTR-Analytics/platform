// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCategoryAndValueLegendSeries,
  calculateMinSubChartWidth,
  calculateSubChartOuterInsets,
  categoryAxisMarking,
  type ChartComponentSizes,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinYTextAxisWidth,
  estimateTierHeaderAndLabelGapWidth,
  getDimensionMembers,
  maxNVisible,
  maxProportionalPaneCategoryAxisExtent,
  measureXValueAxisHeight,
  paneAxisSides,
  paneCategoryAxisExtent,
  type RenderContext,
  resolveChartStyleAndData,
  resolveDefaultLegend,
  tierHeadersStandAbove,
} from "../deps.ts";
import { getChartOHDataTransformed } from "../get_chartoh_data.ts";
import type { ChartOHDataTransformed, ChartOHInputs } from "../types.ts";

export function resolveChartOHStyleAndData(
  inputs: ChartOHInputs,
  fitScale?: number,
  data?: ChartOHDataTransformed,
) {
  return resolveChartStyleAndData(
    inputs,
    (cs) => cs.getMergedChartOHStyle(),
    (d, ms) =>
      getChartOHDataTransformed(d, ms.content.bars.stacking === "stacked"),
    fitScale,
    data,
  );
}

export function getChartOHComponentSizes(
  rc: RenderContext,
  inputs: ChartOHInputs,
  data: ChartOHDataTransformed,
  scale?: number,
): ChartComponentSizes {
  const { customFigureStyle: cs, mergedStyle: ms } = resolveChartOHStyleAndData(
    inputs,
    scale,
    data,
  );

  const minSubChartWidth = calculateMinSubChartWidth(rc, ms.xValueAxis, [
    { axisLabel: data.xValueAxisLabel, axisStyle: ms.xValueAxis },
    {
      axisLabel: data.secondValueAxis?.axisLabel,
      axisStyle: ms.secondValueAxis,
    },
  ]);

  const xAxesHeight = measureXValueAxisHeight(
    rc,
    data.xValueAxisLabel,
    ms.xValueAxis,
    ms.grid,
    minSubChartWidth,
  ) +
    (data.secondValueAxis === undefined ? 0 : measureXValueAxisHeight(
      rc,
      data.secondValueAxis.axisLabel,
      ms.secondValueAxis,
      ms.grid,
      minSubChartWidth,
    ));

  // Y-text axis width (sample). Actual width depends on indicator labels;
  // the estimator gives a conservative minimum.
  const minYAxesWidth = estimateMinYTextAxisWidth(
    rc,
    ms.yTextAxis,
    ms.grid,
    estimateTierHeaderAndLabelGapWidth(rc, data.tier, data.lane, ms),
  );

  // minSubChartHeight — nIndicators × tick-label height (+ strokes).
  // Mirror of ChartOV's minSubChartWidth formula.
  const indicatorMembers = data.indicator.members;
  const nIndicators = indicatorMembers.length;
  const textStyle = ms.yTextAxis.text.yTextAxisTickLabels;
  const contentMaxWidth = Infinity;
  let maxTickLabelH = 0;
  for (const member of indicatorMembers) {
    const mText = rc.mText(member.label, textStyle, contentMaxWidth);
    if (mText.dims.h() > maxTickLabelH) maxTickLabelH = mText.dims.h();
  }
  // Unbalanced membership: reserve height for the fullest pane, not the
  // global union. maxTickLabelH stays measured from the global label set
  // (a safe upper bound for any pane's subset).
  const nSlots = maxNVisible(
    data.visibleIndicatorsByPane,
    nIndicators,
  );
  // Unbalanced tier membership: reserve height for the fullest pane.
  const nTiers = maxNVisible(
    data.visibleTiersByPane,
    getDimensionMembers(data.tier).length,
  );
  const axes = {
    kind: "category-and-value",
    orientation: "horizontal",
    secondX: data.secondValueAxis,
  } as const;
  const axisSides = paneAxisSides(
    ms,
    axes,
    tierHeadersStandAbove(ms, data.tier, data.lane),
  );
  const categoryAxis = {
    tickPlacement: ms.yTextAxis.tickPosition,
    along: "height",
  } as const;
  const marking = categoryAxisMarking(
    categoryAxis.tickPlacement,
    ms.grid,
    axisSides,
    categoryAxis.along,
  );
  // The height floor is the fullest pane's TOTAL, its tiers' slots at the
  // label height, their stroke reserves and what the axis draws at their
  // ends, expressed per tier so the uniform decomposition (× nTiers) recovers
  // the pane total: under proportional tiers, each tier its own visible
  // count, else every tier the fullest pane's.
  const minSubChartHeight =
    (data.visibleIndicatorsByPaneTier
      ? maxProportionalPaneCategoryAxisExtent(
        data.visibleIndicatorsByPaneTier,
        maxTickLabelH,
        marking,
      )
      : paneCategoryAxisExtent(
        marking,
        Array(nTiers).fill(nSlots),
        maxTickLabelH,
      )) / Math.max(1, nTiers);

  const resolvedLegendLabels = resolveDefaultLegend(
    inputs.legend,
    data.series,
  );
  const legendSeries = buildCategoryAndValueLegendSeries(ms.content, data);

  return {
    customFigureStyle: cs,
    mergedStyle: ms,
    nLanes: getDimensionMembers(data.lane).length,
    nTiers,
    nPanes: getDimensionMembers(data.pane).length,
    minSubChartWidth,
    minSubChartHeight,
    xAxesHeight,
    paneHeaderHeight: estimateChartHeaderHeight(rc, ms.text.paneHeaders),
    minYAxesWidth,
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
    axisSides,
    categoryAxis,
  };
}
