// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { measureChartOV } from "./_internal/measure_chartov.ts";
import {
  getChartOVComponentSizes,
  resolveChartOVStyleAndData,
} from "./_internal/get_size_info.ts";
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
import type {
  ChartOVDataTransformed,
  ChartOVInputs,
  MeasuredChartOV,
} from "./types.ts";

export const ChartOVRenderer = defineFigureRenderer({
  figureType: "chart-ov",
  measure,
  getIdealHeight,
});

function measure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: ChartOVInputs,
  scale: number,
): MeasuredChartOV {
  const data = resolveChartOVStyleAndData(inputs).transformedData;
  return measureChartWithAutofit(
    rc,
    bounds,
    inputs,
    scale,
    (fitScale) => getChartOVComponentSizes(rc, inputs, data, fitScale),
    (bodyRcd, paneGrid, fitScale, contentStyleMemo) =>
      measureChartOV(
        rc,
        bodyRcd,
        inputs,
        paneGrid,
        fitScale,
        data,
        false,
        contentStyleMemo,
      ),
    buildOVProbeSizing(rc, inputs, data),
  );
}

function getIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: ChartOVInputs,
): SizeConstraints {
  const data = resolveChartOVStyleAndData(inputs).transformedData;
  return getChartSizeConstraintsByMeasure(
    rc,
    width,
    inputs,
    (scale) => getChartOVComponentSizes(rc, inputs, data, scale),
    buildOVProbeSizing(rc, inputs, data),
  );
}

// Probes run layout-only: they consume the returned geometry, never the
// primitives, so content-primitive generation is skipped.
function buildOVProbeSizing(
  rc: RenderContext,
  inputs: ChartOVInputs,
  data: ChartOVDataTransformed,
): ChartProbeSizing {
  return {
    probeMeasure: (bodyRcd, paneGrid, scale, contentStyleMemo) =>
      measureChartOV(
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
    slotMembers: { along: "width" },
  };
}
