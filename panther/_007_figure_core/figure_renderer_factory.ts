// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type RectCoordsDims,
  type RenderContext,
  type Renderer,
  renderScene,
  type SizeConstraints,
} from "./deps.ts";
import type { MeasuredFigureBase } from "./measure_types.ts";
import type { FigureInputsBase } from "./types.ts";

// The figure scene drawn at the corner of the bounds it was measured in.
export function renderFigure(
  rc: RenderContext,
  { bounds, scene }: MeasuredFigureBase<unknown>,
): void {
  rc.withTransform(
    { sf: 1, origin: { x: bounds.x(), y: bounds.y() } },
    () => renderScene(rc, scene),
  );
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
    scale: number,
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
    measure: (rc, bounds, inputs, scale) =>
      def.measure(rc, bounds, inputs, scale ?? 1),
    render: renderFigure,
    measureAndRender: (rc, bounds, inputs) =>
      renderFigure(rc, def.measure(rc, bounds, inputs, 1)),
    getIdealHeight: def.getIdealHeight,
  };
}
