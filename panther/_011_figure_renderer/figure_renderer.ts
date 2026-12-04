// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ChartOHInputs,
  ChartOHRenderer,
  type ChartOVInputs,
  ChartOVRenderer,
  type DiagramInputs,
  DiagramRenderer,
  figureOverflow,
  type FigureOverflowCause,
  generateAnnotationPrimitives,
  type MapInputs,
  MapRenderer,
  type MeasuredChartOH,
  type MeasuredChartOV,
  type MeasuredDiagram,
  type MeasuredMap,
  type MeasuredPie,
  type MeasuredScatter,
  type MeasuredScene,
  type MeasuredTable,
  type MeasuredTimeseries,
  type PieInputs,
  PieRenderer,
  type Primitive,
  type RectCoordsDims,
  type RenderContext,
  type Renderer,
  type ScatterInputs,
  ScatterRenderer,
  type SceneInputs,
  SceneRenderer,
  type SizeConstraints,
  type TableInputs,
  TableRenderer,
  type TimeseriesInputs,
  TimeseriesRenderer,
} from "./deps.ts";

// ================================================================================
// TYPES
// ================================================================================

export type FigureInputs =
  | TableInputs
  | ChartOVInputs
  | ChartOHInputs
  | TimeseriesInputs
  | MapInputs
  | PieInputs
  | ScatterInputs
  | SceneInputs
  | DiagramInputs;

type MeasuredByRenderer =
  | MeasuredTable
  | MeasuredChartOV
  | MeasuredChartOH
  | MeasuredTimeseries
  | MeasuredMap
  | MeasuredPie
  | MeasuredScatter
  | MeasuredScene
  | MeasuredDiagram;

// A figure overflows where it needs more room than its rect gives, as a
// layout and a page do, and names each cause: its floor where that does not
// fit, a pie's or a map's where one does not fit its slot or sub-chart, a
// scene's custom elements', and a part of a primitive drawn past its rect.
export type MeasuredFigure = MeasuredByRenderer & {
  overflow: boolean;
  overflowCauses: FigureOverflowCause[];
};

export type FigureType = FigureInputs["figureType"];

// ================================================================================
// RENDERER
// ================================================================================

export const FigureRenderer: Renderer<FigureInputs, MeasuredFigure> = {
  isType(inputs: unknown): inputs is FigureInputs {
    if (
      typeof inputs !== "object" || inputs === null || !("figureType" in inputs)
    ) {
      return false;
    }
    // The cast makes the switch exhaustiveness-checked: a new FigureInputs
    // member fails typecheck here (and in getFigureRenderer) until its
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
      case "scene":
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
  ): MeasuredFigure {
    return measureFigure(rc, bounds, inputs);
  },

  render(rc: RenderContext, measured: MeasuredFigure): void {
    renderFigure(rc, measured);
  },

  measureAndRender(
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: FigureInputs,
  ): void {
    const measured = measureFigure(rc, bounds, inputs);
    renderFigure(rc, measured);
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

// ================================================================================
// MEASURE AND RENDER FUNCTIONS
// ================================================================================

function measureFigure(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputs,
): MeasuredFigure {
  const renderer = getFigureRenderer(inputs);
  const measured = renderer.measure(rc, bounds, inputs);
  const annotations = inputs.annotations?.length
    ? generateAnnotationPrimitives(
      rc,
      inputs.annotations,
      measured.primitives,
      measured.customFigureStyle.sf,
    )
    : [];
  const overflowCauses = figureOverflowCauses(measured, annotations);
  return {
    ...measured,
    primitives: [...measured.primitives, ...annotations],
    overflow: overflowCauses.length > 0,
    overflowCauses,
  };
}

// A part of a figure's own primitive drawn past its rect is a leftover where
// the figure names a cause of its floor, a slot or a sub-chart, and a part of
// a custom element's primitive where the element's draw returned a cause,
// since each of those states the misfit whole; an annotation's is named
// always, since no fit counts an annotation.
function figureOverflowCauses(
  measured: MeasuredByRenderer,
  annotations: Primitive[],
): FigureOverflowCause[] {
  const floor = measured.floorOverflowCauses;
  const places = floor.length > 0 ? [] : placeOverflowCauses(measured);
  const elements = "customOverflowCauses" in measured
    ? measured.customOverflowCauses
    : [];
  const own = floor.length > 0 || places.length > 0 ? [] : figureOverflow(
    primitivesOutsideElements(measured.primitives, elements),
    measured.bounds,
  );
  return [
    ...floor,
    ...places,
    ...elements,
    ...own,
    ...figureOverflow(annotations, measured.bounds),
  ];
}

function placeOverflowCauses(
  measured: MeasuredByRenderer,
): FigureOverflowCause[] {
  if ("slotOverflowCauses" in measured) {
    return measured.slotOverflowCauses;
  }
  if ("subChartOverflowCauses" in measured) {
    return measured.subChartOverflowCauses;
  }
  return [];
}

function primitivesOutsideElements(
  primitives: Primitive[],
  elementCauses: Extract<FigureOverflowCause, { where: "element" }>[],
): Primitive[] {
  const prefixes = [...new Set(elementCauses.map((c) => `${c.element}/`))];
  return primitives.filter((p) =>
    !prefixes.some((prefix) => p.key.startsWith(prefix))
  );
}

function renderFigure(rc: RenderContext, measured: MeasuredFigure): void {
  const renderer = getFigureRenderer(measured.inputs);
  renderer.render(rc, measured);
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
  // need no casts, and only ever pass the inputs/measured the renderer was
  // selected for.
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
    case "scene":
      return SceneRenderer;
    case "diagram":
      return DiagramRenderer;
    default: {
      const _exhaustive: never = inputs;
      throw new Error("Unknown figure type");
    }
  }
}
