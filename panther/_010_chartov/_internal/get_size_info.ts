// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCategoryAndValueLegendSeries,
  calculateMinSubChartHeight,
  calculateSubChartOuterInsets,
  categoryAxisMarking,
  type ChartComponentSizes,
  estimateChartHeaderHeight,
  estimateMinSurroundsWidth,
  estimateMinXTextAxisHeight,
  estimateMinYValueAxesWidth,
  estimateTierHeaderAndLabelGapWidth,
  getDimensionMembers,
  maxNVisible,
  maxProportionalPaneCategoryAxisExtent,
  measureWidestWord,
  paneAxisSides,
  paneCategoryAxisExtent,
  type RenderContext,
  resolveChartStyleAndData,
  resolveDefaultLegend,
  tierHeadersStandAbove,
} from "../deps.ts";
import { getChartOVDataTransformed } from "../get_chartov_data.ts";
import type { ChartOVDataTransformed, ChartOVInputs } from "../types.ts";

export function resolveChartOVStyleAndData(
  inputs: ChartOVInputs,
  fitScale?: number,
  data?: ChartOVDataTransformed,
) {
  return resolveChartStyleAndData(
    inputs,
    (cs) => cs.getMergedChartOVStyle(),
    (d, ms) =>
      getChartOVDataTransformed(d, ms.content.bars.stacking === "stacked"),
    fitScale,
    data,
  );
}

export function getChartOVComponentSizes(
  rc: RenderContext,
  inputs: ChartOVInputs,
  data: ChartOVDataTransformed,
  scale?: number,
): ChartComponentSizes {
  const { customFigureStyle: cs, mergedStyle: ms } = resolveChartOVStyleAndData(
    inputs,
    scale,
    data,
  );

  const textStyle = ms.xTextAxis.text.xTextAxisTickLabels;
  const indicatorMembers = data.indicator.members;
  const nIndicators = indicatorMembers.length;

  // Per-column width floor for the x-text axis. The renderer draws the labels
  // differently depending on rotation, so the floor must too (see the sizing
  // invariant in DOC_SIZING_MODEL.md):
  //   - vertical (rotated) labels run UP the column, so a column only needs the
  //     label's horizontal footprint — one line-height — not the word width.
  //   - horizontal labels wrap at the column width, so a column must be at least
  //     as wide as the widest word or that word overflows/clips.
  // (Symmetric known limitation, like the horizontal branch ignoring soft-wrap
  // beyond the widest word: a vertical label long enough to wrap past the height
  // cap has a taller footprint than one line; that rare short-chart case is not
  // floored here.)
  let minSlotExtent = 0;
  if (ms.xTextAxis.verticalTickLabels) {
    for (const member of indicatorMembers) {
      const lineH = rc.mText(member.label, textStyle, Infinity).dims.h();
      minSlotExtent = Math.max(minSlotExtent, lineH);
    }
  } else {
    for (const member of indicatorMembers) {
      minSlotExtent = Math.max(
        minSlotExtent,
        measureWidestWord(rc, member.label, textStyle),
      );
    }
  }

  // Unbalanced membership: reserve width for the fullest pane, not the
  // global union. minSlotExtent stays measured from the global label set
  // (a safe upper bound for any pane's subset).
  const nSlots = maxNVisible(
    data.visibleIndicatorsByPane,
    nIndicators,
  );
  // Unbalanced lane membership: reserve width for the fullest pane.
  const nLanes = maxNVisible(
    data.visibleLanesByPane,
    getDimensionMembers(data.lane).length,
  );
  const axes = {
    kind: "category-and-value",
    orientation: "vertical",
    secondY: data.secondValueAxis,
  } as const;
  const axisSides = paneAxisSides(
    ms,
    axes,
    tierHeadersStandAbove(ms, data.tier, data.lane),
  );
  const categoryAxis = {
    tickPlacement: ms.xTextAxis.tickPosition,
    along: "width",
  } as const;
  const marking = categoryAxisMarking(
    categoryAxis.tickPlacement,
    ms.grid,
    axisSides,
    categoryAxis.along,
  );
  // The width floor is the fullest pane's TOTAL, its lanes' slots at the
  // column width, their stroke reserves and what the axis draws at their
  // ends, expressed per lane so the uniform decomposition (× nLanes) recovers
  // the pane total: under proportional lanes, each lane its own visible
  // count, else every lane the fullest pane's.
  const minSubChartWidth =
    (data.visibleIndicatorsByPaneLane
      ? maxProportionalPaneCategoryAxisExtent(
        data.visibleIndicatorsByPaneLane,
        minSlotExtent,
        marking,
      )
      : paneCategoryAxisExtent(
        marking,
        Array(nLanes).fill(nSlots),
        minSlotExtent,
      )) / Math.max(1, nLanes);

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
    nLanes,
    nTiers: getDimensionMembers(data.tier).length,
    nPanes: getDimensionMembers(data.pane).length,
    minSubChartWidth,
    minSubChartHeight,
    xAxesHeight: estimateMinXTextAxisHeight(rc, ms.xTextAxis, ms.grid),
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
    axisSides,
    categoryAxis,
    // Proportional layout: per-slot width floor for the ragged width
    // decomposition (proportional OV pane widths sum per-pane totals).
    minSlotExtent: data.visibleIndicatorsByPaneLane ? minSlotExtent : undefined,
  };
}
