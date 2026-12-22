// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartOHInputs,
  ChartOHRenderer,
  type ChartOVInputs,
  ChartOVRenderer,
  defineDiagramRenderer,
  type DiagramBuilderOf,
  type DiagramInputsOf,
  type FigureOverflowCause,
  type MapInputs,
  MapRenderer,
  type MeasuredChartOH,
  type MeasuredChartOV,
  type MeasuredDiagramOf,
  type MeasuredMap,
  type MeasuredPie,
  type MeasuredScatter,
  type MeasuredTable,
  type MeasuredTimeseries,
  type PieInputs,
  PieRenderer,
  type RectCoordsDims,
  type RenderContext,
  type Renderer,
  renderFigure,
  type ScatterInputs,
  ScatterRenderer,
  type SizeConstraints,
  type TableInputs,
  TableRenderer,
  type TimeseriesInputs,
  TimeseriesRenderer,
  withFontFloor,
} from "./deps.ts";
import { figureOverflowCauses } from "./_internal/overflow_causes.ts";

// ================================================================================
// TYPES
// ================================================================================

// A diagram embeds any figure, another diagram among them, so what its builder
// takes, its inputs and its measure are named here, above every renderer.
export type DiagramBuilder = DiagramBuilderOf<FigureInputs>;
export type DiagramInputs = DiagramInputsOf<DiagramBuilder>;
export type MeasuredDiagram = MeasuredDiagramOf<DiagramBuilder>;

export type FigureInputs =
  | TableInputs
  | ChartOVInputs
  | ChartOHInputs
  | TimeseriesInputs
  | MapInputs
  | PieInputs
  | ScatterInputs
  | DiagramInputs;

type MeasuredByRenderer =
  | MeasuredTable
  | MeasuredChartOV
  | MeasuredChartOH
  | MeasuredTimeseries
  | MeasuredMap
  | MeasuredPie
  | MeasuredScatter
  | MeasuredDiagram;

// A figure overflows where it needs more room than its rect gives, as a
// layout and a page do, and names each cause: its floor where that does not
// fit, a pie's or a map's where one does not fit its slot or sub-chart, those of
// the figures a diagram embeds, and a part of a primitive drawn past its rect.
export type MeasuredFigure = MeasuredByRenderer & {
  overflow: boolean;
  overflowCauses: FigureOverflowCause[];
};

export type FigureType = FigureInputs["figureType"];

// ================================================================================
// RENDERER
// ================================================================================

export const DiagramRenderer: Renderer<DiagramInputs, MeasuredDiagram> =
  defineDiagramRenderer<FigureInputs>(measureEmbeddedFigure);

export const FigureRenderer: Renderer<FigureInputs, MeasuredFigure> = {
  isType(inputs: unknown): inputs is FigureInputs {
    if (
      typeof inputs !== "object" || inputs === null || !("figureType" in inputs)
    ) {
      return false;
    }
    // The cast makes the switch exhaustiveness-checked: a new FigureInputs
    // member fails typecheck here (and in pickRenderer) until its
    // tag is handled. Unknown runtime strings fall to default and return false.
    const figureType = inputs.figureType as FigureType;
    switch (figureType) {
      case "table":
      case "chart-ov":
      case "chart-oh":
      case "timeseries":
      case "map":
      case "pie":
      case "scatter":
      case "diagram":
        return true;
      default: {
        const _exhaustive: never = figureType;
        return false;
      }
    }
  },

  measure(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: FigureInputs,
    scale?: number,
  ): MeasuredFigure {
    const measured = getFigureRenderer(inputs).measure(
      rc,
      bounds,
      inputs,
      scale,
    );
    const overflowCauses = figureOverflowCauses(measured);
    return {
      ...measured,
      overflow: overflowCauses.length > 0,
      overflowCauses,
    };
  },

  render: renderFigure,

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: FigureInputs,
  ): void {
    getFigureRenderer(inputs).measureAndRender(rc, bounds, inputs);
  },

  getIdealHeight(
    rc: RenderContext,
    width: number,
    inputs: FigureInputs,
  ): SizeConstraints {
    const renderer = getFigureRenderer(inputs);
    return renderer.getIdealHeight(rc, width, inputs);
  },
};

function measureEmbeddedFigure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputs,
  scale: number,
  minFontSize: number,
): MeasuredFigure {
  return FigureRenderer.measure(
    rc,
    bounds,
    withFontFloor(inputs, minFontSize),
    scale,
  );
}

// ================================================================================
// HELPERS
// ================================================================================

function getFigureRenderer(
  inputs: FigureInputs,
): Renderer<FigureInputs, MeasuredByRenderer> {
  const renderer = pickRenderer(inputs);
  // The single variance point of the dispatch: the tag pairs the inputs with its
  // renderer, but TS cannot carry that pairing through a union of
  // Renderer<T, M> objects (method-parameter contravariance). Widen the
  // matched renderer to the union-typed Renderer once, here — callers then
  // need no casts, and only ever pass the inputs the renderer was selected
  // for.
  return renderer as unknown as Renderer<FigureInputs, MeasuredByRenderer>;
}

function pickRenderer(inputs: FigureInputs) {
  switch (inputs.figureType) {
    case "table":
      return TableRenderer;
    case "chart-ov":
      return ChartOVRenderer;
    case "chart-oh":
      return ChartOHRenderer;
    case "timeseries":
      return TimeseriesRenderer;
    case "map":
      return MapRenderer;
    case "pie":
      return PieRenderer;
    case "scatter":
      return ScatterRenderer;
    case "diagram":
      return DiagramRenderer;
    default: {
      const _exhaustive: never = inputs;
      throw new Error("Unknown figure type");
    }
  }
}
