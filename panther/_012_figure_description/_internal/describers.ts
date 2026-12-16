// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import "./coverage.ts";
import {
  type ChartOHInputs,
  type ChartOVInputs,
  CustomFigureStyle,
  type FigureInputs,
  type FigureType,
  getChartOHDataTransformed,
  getChartOVDataTransformed,
  getTimeseriesDataTransformed,
  type TimeseriesInputs,
} from "../deps.ts";
import { chartAltText, type ChartSpec, describeChart } from "./chart.ts";
import type { DescriptionParts } from "./common.ts";
import {
  describeDiagram,
  describeScene,
  diagramAltText,
  sceneAltText,
} from "./diagram.ts";
import { describeMap, mapAltText } from "./map.ts";
import { describePie, pieAltText } from "./pie.ts";
import { describeScatter, scatterAltText } from "./scatter.ts";
import { describeTable, tableAltText } from "./table.ts";
import type { ResolvedOptions } from "./values.ts";

export type FigureDescriber<TInputs> = {
  describe: (inputs: TInputs, options: ResolvedOptions) => DescriptionParts;
  altText: (inputs: TInputs, options: ResolvedOptions) => DescriptionParts;
};

function chartOVSpec(inputs: ChartOVInputs): ChartSpec {
  const style = new CustomFigureStyle(inputs.style).getMergedChartOVStyle();
  const data = getChartOVDataTransformed(
    inputs.data,
    style.content.bars.stacking === "stacked",
  );
  return {
    kind: "chart-ov",
    inputs,
    data,
    along: { kind: "categories", indicator: data.indicator, how: "across" },
    masks: {
      visibleIndicatorsByPane: data.visibleIndicatorsByPane,
      visibleLanesByPane: data.visibleLanesByPane,
      byTierOrLane: data.visibleIndicatorsByPaneLane === undefined
        ? undefined
        : { dimension: "lane", masks: data.visibleIndicatorsByPaneLane },
    },
    valueAxisLabel: data.yValueAxisLabel,
    content: style.content,
    formatters: {
      first: style.yValueAxis.tickLabelFormatter,
      second: style.secondValueAxis.tickLabelFormatter,
    },
    ownLimits: style.yValueAxis.allowIndividualTierLimits ? "tier" : undefined,
  };
}

function chartOHSpec(inputs: ChartOHInputs): ChartSpec {
  const style = new CustomFigureStyle(inputs.style).getMergedChartOHStyle();
  const data = getChartOHDataTransformed(
    inputs.data,
    style.content.bars.stacking === "stacked",
  );
  return {
    kind: "chart-oh",
    inputs,
    data,
    along: { kind: "categories", indicator: data.indicator, how: "down" },
    masks: {
      visibleIndicatorsByPane: data.visibleIndicatorsByPane,
      visibleTiersByPane: data.visibleTiersByPane,
      byTierOrLane: data.visibleIndicatorsByPaneTier === undefined
        ? undefined
        : { dimension: "tier", masks: data.visibleIndicatorsByPaneTier },
    },
    valueAxisLabel: data.xValueAxisLabel,
    content: style.content,
    formatters: {
      first: style.xValueAxis.tickLabelFormatter,
      second: style.secondValueAxis.tickLabelFormatter,
    },
    ownLimits: style.xValueAxis.allowIndividualLaneLimits ? "lane" : undefined,
  };
}

function timeseriesSpec(inputs: TimeseriesInputs): ChartSpec {
  const style = new CustomFigureStyle(inputs.style).getMergedTimeseriesStyle();
  const data = getTimeseriesDataTransformed(
    inputs.data,
    style.content.bars.stacking === "stacked",
  );
  return {
    kind: "timeseries",
    inputs,
    data,
    along: {
      kind: "periods",
      name: data.period.name,
      periodType: data.period.periodType,
      timeMin: data.period.timeMin,
      nTimePoints: data.period.nTimePoints,
      ethiopian: style.xPeriodAxis.calendar === "ethiopian",
    },
    masks: {},
    valueAxisLabel: data.yValueAxisLabel,
    content: style.content,
    formatters: {
      first: style.yValueAxis.tickLabelFormatter,
      second: style.secondValueAxis.tickLabelFormatter,
    },
    ownLimits: style.yValueAxis.allowIndividualTierLimits ? "tier" : undefined,
  };
}

// A figure type added to FigureInputs has no key here, so the typecheck fails
// until it is described.
export const FIGURE_DESCRIBERS: {
  [K in FigureType]: FigureDescriber<Extract<FigureInputs, { figureType: K }>>;
} = {
  table: { describe: describeTable, altText: tableAltText },
  "chart-ov": {
    describe: (inputs, options) => describeChart(chartOVSpec(inputs), options),
    altText: (inputs, options) => chartAltText(chartOVSpec(inputs), options),
  },
  "chart-oh": {
    describe: (inputs, options) => describeChart(chartOHSpec(inputs), options),
    altText: (inputs, options) => chartAltText(chartOHSpec(inputs), options),
  },
  timeseries: {
    describe: (inputs, options) =>
      describeChart(timeseriesSpec(inputs), options),
    altText: (inputs, options) => chartAltText(timeseriesSpec(inputs), options),
  },
  map: { describe: describeMap, altText: mapAltText },
  pie: { describe: describePie, altText: pieAltText },
  scatter: { describe: describeScatter, altText: scatterAltText },
  scene: { describe: describeScene, altText: sceneAltText },
  diagram: { describe: describeDiagram, altText: diagramAltText },
};

// The one place the type pairs a figure's inputs with its describer, which
// TypeScript cannot carry through an indexed access on a union.
export function describerOf(
  inputs: FigureInputs,
): FigureDescriber<FigureInputs> {
  return FIGURE_DESCRIBERS[inputs.figureType] as FigureDescriber<FigureInputs>;
}
