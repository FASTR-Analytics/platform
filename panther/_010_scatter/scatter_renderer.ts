// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getScatterComponentSizes } from "./_internal/get_size_info.ts";
import { measureScatter } from "./_internal/measure_scatter.ts";
import {
  type ChartProbeSizing,
  defineFigureRenderer,
  getChartSizeConstraintsByMeasure,
  measureChartWithAutofit,
  type RectCoordsDims,
  type RenderContext,
  resolveValueAxisSubChartHeight,
  type SizeConstraints,
} from "./deps.ts";
import { getScatterDataTransformed } from "./get_scatter_data.ts";
import type {
  MeasuredScatter,
  ScatterDataTransformed,
  ScatterInputs,
} from "./types.ts";

export const ScatterRenderer = defineFigureRenderer({
  figureType: "scatter",
  measure,
  getIdealHeight,
});

function measure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: ScatterInputs,
  scale: number,
): MeasuredScatter {
  const data = getScatterDataTransformed(inputs.data);
  return measureChartWithAutofit(
    rc,
    bounds,
    inputs,
    scale,
    (fitScale) => getScatterComponentSizes(rc, inputs, data, fitScale),
    (bodyRcd, paneGrid, fitScale, contentStyleMemo) =>
      measureScatter(
        rc,
        bodyRcd,
        inputs,
        paneGrid,
        fitScale,
        data,
        false,
        contentStyleMemo,
      ),
    buildScatterProbeSizing(rc, inputs, data),
  );
}

function getIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: ScatterInputs,
): SizeConstraints {
  const data = getScatterDataTransformed(inputs.data);
  return getChartSizeConstraintsByMeasure(
    rc,
    width,
    inputs,
    (scale) => getScatterComponentSizes(rc, inputs, data, scale),
    buildScatterProbeSizing(rc, inputs, data),
  );
}

// Probes run layout-only: they consume the returned geometry, never the
// primitives, so content-primitive generation is skipped.
function buildScatterProbeSizing(
  rc: RenderContext,
  inputs: ScatterInputs,
  data: ScatterDataTransformed,
): ChartProbeSizing {
  return {
    probeMeasure: (bodyRcd, paneGrid, scale, contentStyleMemo) =>
      measureScatter(
        rc,
        bodyRcd,
        inputs,
        paneGrid,
        scale,
        data,
        true,
        contentStyleMemo,
      ).paneLayouts,
    resolveTarget: resolveValueAxisSubChartHeight,
  };
}
