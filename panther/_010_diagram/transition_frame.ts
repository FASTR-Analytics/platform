// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  generateSurroundsPrimitives,
  lowerTransitionFrame,
  renderFigureBackground,
  renderFigurePrimitives,
} from "./deps.ts";
import type {
  Measured,
  PhaseProgress,
  RenderContext,
  TransitionFrame,
  TransitionSide,
} from "./deps.ts";
import type { MeasuredDiagram } from "./types.ts";

export function isMeasuredDiagram<M extends Measured<{ figureType: string }>>(
  m: M,
): m is M & MeasuredDiagram {
  return m.inputs.figureType === "diagram";
}

export function renderDiagramTransitionFrame(
  rc: RenderContext,
  from: MeasuredDiagram,
  to: MeasuredDiagram,
  ph: PhaseProgress,
): TransitionFrame {
  const frame = lowerTransitionFrame(
    rc,
    transitionSide(from),
    transitionSide(to),
    ph,
  );
  renderFigureBackground(rc, to.measuredSurrounds);
  renderFigurePrimitives(rc, frame.primitives);
  return frame;
}

function transitionSide(m: MeasuredDiagram): TransitionSide {
  return {
    scene: m.scene,
    sf: m.sf,
    origin: m.origin,
    surrounds: generateSurroundsPrimitives(m.measuredSurrounds),
  };
}
