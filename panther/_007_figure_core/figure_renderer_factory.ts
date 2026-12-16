// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type RectCoordsDims,
  type RenderContext,
  type Renderer,
  renderFigurePrimitives,
  type SizeConstraints,
} from "./deps.ts";
import { renderFigureBackground } from "./_surrounds/render_figure_background.ts";
import type { MeasuredFigureBase } from "./measure_types.ts";
import type { FigureInputsBase } from "./types.ts";

export function renderFigure(
  rc: RenderContext,
  measured: MeasuredFigureBase<unknown>,
): void {
  renderFigureBackground(rc, measured.measuredSurrounds);
  renderFigurePrimitives(rc, measured.primitives);
}

export function defineFigureRenderer<
  TInputs extends FigureInputsBase & { figureType: string },
  TMeasured extends MeasuredFigureBase<TInputs>,
>(def: {
  figureType: TInputs["figureType"];
  measure: (
    rc: RenderContext,
    bounds: RectCoordsDims,
    inputs: TInputs,
  ) => TMeasured;
  getIdealHeight: (
    rc: RenderContext,
    width: number,
    inputs: TInputs,
  ) => SizeConstraints;
}): Renderer<TInputs, TMeasured> {
  return {
    isType: (inputs: unknown): inputs is TInputs =>
      typeof inputs === "object" && inputs !== null &&
      "figureType" in inputs && inputs.figureType === def.figureType,
    measure: def.measure,
    render: renderFigure,
    measureAndRender: (rc, bounds, inputs) =>
      renderFigure(rc, def.measure(rc, bounds, inputs)),
    getIdealHeight: def.getIdealHeight,
  };
}
