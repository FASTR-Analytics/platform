// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { measureTimeseries } from "./_internal/measure_timeseries.ts";
import {
  getTimeseriesComponentSizes,
  resolveTimeseriesStyleAndData,
} from "./_internal/get_size_info.ts";
import {
  type ChartProbeSizing,
  defineFigureRenderer,
  getChartSizeConstraintsByMeasure,
  measureChartWithAutofit,
  RectCoordsDims,
  type RenderContext,
  resolveValueAxisSubChartHeight,
  type SizeConstraints,
} from "./deps.ts";
import type {
  MeasuredTimeseries,
  TimeseriesDataTransformed,
  TimeseriesInputs,
} from "./types.ts";

export const TimeseriesRenderer = defineFigureRenderer({
  figureType: "timeseries",
  measure,
  getIdealHeight,
});

function measure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: TimeseriesInputs,
): MeasuredTimeseries {
  const data = resolveTimeseriesStyleAndData(inputs).transformedData;
  return measureChartWithAutofit(
    rc,
    bounds,
    inputs,
    (scale) => getTimeseriesComponentSizes(rc, inputs, data, scale),
    (rc2, b, inp, paneGrid, fitScale, contentStyleMemo) =>
      measureTimeseries(
        rc2,
        b,
        inp,
        paneGrid,
        fitScale,
        data,
        false,
        contentStyleMemo,
      ),
    buildTimeseriesProbeSizing(rc, inputs, data),
  );
}

function getIdealHeight(
  rc: RenderContext,
  width: number,
  inputs: TimeseriesInputs,
): SizeConstraints {
  const data = resolveTimeseriesStyleAndData(inputs).transformedData;
  return getChartSizeConstraintsByMeasure(
    rc,
    width,
    inputs,
    (scale) => getTimeseriesComponentSizes(rc, inputs, data, scale),
    buildTimeseriesProbeSizing(rc, inputs, data),
  );
}

// Probes run layout-only: they consume the returned geometry, never the
// primitives, so content-primitive generation is skipped.
function buildTimeseriesProbeSizing(
  rc: RenderContext,
  inputs: TimeseriesInputs,
  data: TimeseriesDataTransformed,
): ChartProbeSizing {
  return {
    probeMeasure: (width, probeH, paneGrid, scale, contentStyleMemo) =>
      measureTimeseries(
        rc,
        new RectCoordsDims([0, 0, width, probeH]),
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
