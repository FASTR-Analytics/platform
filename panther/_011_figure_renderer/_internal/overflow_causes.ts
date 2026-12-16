// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  figureOverflow,
  type FigureOverflowCause,
  type Primitive,
  type RectCoordsDims,
} from "../deps.ts";

export type FigureCauseSources = {
  floor: Extract<FigureOverflowCause, { where: "figure" }>[];
  places: Extract<FigureOverflowCause, { where: "slot" | "sub-chart" }>[];
  elements: Extract<FigureOverflowCause, { where: "element" }>[];
  primitives: Primitive[];
  annotations: Primitive[];
  bounds: RectCoordsDims;
};

// A part of a figure's own primitive drawn past its rect is a leftover where
// the figure names a cause of its floor, a slot or a sub-chart, and a part of
// a custom element's primitive, keyed under the element's key, where the
// element's draw returned a cause, since each of those states the misfit
// whole; an annotation's is named always, since no fit counts an annotation.
// A figure below its floor names no slot or sub-chart, which its floor's
// cause states.
export function figureOverflowCauses(
  sources: FigureCauseSources,
): FigureOverflowCause[] {
  const { floor, elements, bounds } = sources;
  const places = floor.length > 0 ? [] : sources.places;
  const stated = elements.map((cause) => `${cause.element.key}/`);
  const own = floor.length > 0 || places.length > 0 ? [] : figureOverflow(
    sources.primitives.filter((p) =>
      !stated.some((prefix) => p.key.startsWith(prefix))
    ),
    bounds,
  );
  return [
    ...floor,
    ...places,
    ...elements,
    ...own,
    ...figureOverflow(sources.annotations, bounds),
  ];
}
