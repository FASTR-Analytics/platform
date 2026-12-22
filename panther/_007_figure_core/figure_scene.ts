// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Affine,
  Rect,
  RectCoordsDims,
  Scene,
  SceneElement,
} from "./deps.ts";
import { generateFigureBackgroundPrimitive } from "./_surrounds/generate_figure_background_primitive.ts";
import type { MeasuredSurrounds } from "./_surrounds/measure_surrounds.ts";

// Where a figure's body sub-scene stands: its frame, the size of the rect the
// body shares with the legend; the affine that places it at that rect's corner;
// and the body's own rect in its DU. The affine's scale is 1, because a body is
// laid out at the fit scale through the style.
export type BodyPlacement = {
  frame: Rect;
  affine: Affine;
  bodyRcd: RectCoordsDims;
};

export function getBodyPlacement(ms: MeasuredSurrounds): BodyPlacement {
  const { bodyAndLegendRcd, bodyRcd } = ms;
  const origin = { x: bodyAndLegendRcd.x(), y: bodyAndLegendRcd.y() };
  return {
    frame: {
      x: 0,
      y: 0,
      w: bodyAndLegendRcd.w(),
      h: bodyAndLegendRcd.h(),
    },
    affine: { sf: 1, origin },
    bodyRcd: bodyRcd.getAdjusted((r) => ({
      x: r.x() - origin.x,
      y: r.y() - origin.y,
    })),
  };
}

// A figure's scene, the corner of its frame at the origin: its background, where
// it has one, then the elements given: its body sub-scene and its figure texts,
// or what a transition frame paints.
export function buildFigureScene(
  ms: MeasuredSurrounds,
  elements: SceneElement[],
): Scene {
  const background = generateFigureBackgroundPrimitive(ms);
  return {
    frame: ms.bounds.asObject(),
    elements: background === undefined ? elements : [background, ...elements],
  };
}
