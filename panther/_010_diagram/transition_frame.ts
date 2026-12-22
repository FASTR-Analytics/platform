// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildFigureScene,
  generateSurroundsPrimitives,
  lowerTransitionFrame,
  renderFigure,
} from "./deps.ts";
import type {
  Measured,
  PhaseProgress,
  RenderContext,
  TransitionFrame,
  TransitionSide,
} from "./deps.ts";
import type { MeasuredDiagramOf } from "./types.ts";

export function isMeasuredDiagram<M extends Measured<{ figureType: string }>>(
  m: M,
): m is Extract<M, { inputs: { figureType: "diagram" } }> {
  return m.inputs.figureType === "diagram";
}

// Paints the frame as the target with the frame's scene for its own, in the
// target's bounds and on the target's background from frame zero, and returns
// it with that background among its elements.
export function renderDiagramTransitionFrame<TBuilder>(
  rc: RenderContext,
  from: MeasuredDiagramOf<TBuilder>,
  to: MeasuredDiagramOf<TBuilder>,
  ph: PhaseProgress,
): TransitionFrame {
  const frame = lowerTransitionFrame(
    rc,
    transitionSide(from),
    transitionSide(to),
    ph,
  );
  const scene = buildFigureScene(to.measuredSurrounds, frame.elements);
  renderFigure(rc, { ...to, scene });
  return { ...frame, elements: scene.elements };
}

function transitionSide<TBuilder>(
  m: MeasuredDiagramOf<TBuilder>,
): TransitionSide {
  return {
    ...m.diagram,
    surrounds: generateSurroundsPrimitives(m.measuredSurrounds),
  };
}
