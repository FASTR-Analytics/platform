// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { measureChartOV } from "./_internal/measure_chartov.ts";
import { renderChartOV } from "./_internal/render_chartov.ts";
import {
  getChartOVComponentSizes,
  resolveChartOVStyleAndData,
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
  ChartOVDataTransformed,
  ChartOVInputs,
  MeasuredChartOV,
} from "./types.ts";

// Probes run layout-only: they consume the returned geometry, never the
// primitives, so content-primitive generation is skipped.
function buildOVProbeSizing(
  rc: RenderContext,
  inputs: ChartOVInputs,
  data: ChartOVDataTransformed,
): ChartProbeSizing {
  return {
    probeMeasure: (width, probeH, paneGrid, scale, contentStyleMemo) =>
      measureChartOV(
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
    slotMembers: { along: "width" },
  };
}

function measureOV(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: ChartOVInputs,
): MeasuredChartOV {
  const data = resolveChartOVStyleAndData(inputs).transformedData;
  return measureChartWithAutofit(
    rc,
    bounds,
    inputs,
    (scale) => getChartOVComponentSizes(rc, inputs, data, scale),
    (rc2, b, inp, paneGrid, fitScale, contentStyleMemo) =>
      measureChartOV(
        rc2,
        b,
        inp,
        paneGrid,
        fitScale,
        data,
        false,
        contentStyleMemo,
      ),
    buildOVProbeSizing(rc, inputs, data),
  );
}

export const ChartOVRenderer: Renderer<ChartOVInputs, MeasuredChartOV> = {
  isType(inputs: unknown): inputs is ChartOVInputs {
    return typeof inputs === "object" && inputs !== null &&
      "figureType" in inputs && inputs.figureType === "chart-ov";
  },

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: ChartOVInputs,
  ): MeasuredChartOV {
    return measureOV(rc, bounds, inputs);
  },

  render(rc: RenderContext, mChartOV: MeasuredChartOV) {
    renderChartOV(rc, mChartOV);
  },

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: ChartOVInputs,
  ): void {
    renderChartOV(rc, measureOV(rc, bounds, inputs));
  },

  getIdealHeight(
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
  },
};
