// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { measureTimeseries } from "./_internal/measure_timeseries.ts";
import { renderTimeseries } from "./_internal/render_timeseries.ts";
import {
  getTimeseriesComponentSizes,
  resolveTimeseriesStyleAndData,
} from "./_internal/get_size_info.ts";
import {
  type ChartProbeSizing,
  getChartSizeConstraintsByMeasure,
  measureChartWithAutofit,
  RectCoordsDims,
  type RenderContext,
  type Renderer,
  resolveValueAxisSubChartHeight,
  type SizeConstraints,
} from "./deps.ts";
import type {
  MeasuredTimeseries,
  TimeseriesDataTransformed,
  TimeseriesInputs,
} from "./types.ts";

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

function measureTS(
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

export const TimeseriesRenderer: Renderer<
  TimeseriesInputs,
  MeasuredTimeseries
> = {
  isType(inputs: unknown): inputs is TimeseriesInputs {
    return typeof inputs === "object" && inputs !== null &&
      "figureType" in inputs && inputs.figureType === "timeseries";
  },

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TimeseriesInputs,
  ): MeasuredTimeseries {
    return measureTS(rc, bounds, inputs);
  },

  render(rc: RenderContext, mTimeseries: MeasuredTimeseries) {
    renderTimeseries(rc, mTimeseries);
  },

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TimeseriesInputs,
  ): void {
    renderTimeseries(rc, measureTS(rc, bounds, inputs));
  },

  getIdealHeight(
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
  },
};
