// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Affine,
  figureOverflow,
  type FigureOverflowCause,
  isSubScene,
  type MeasuredFigureBase,
  type Primitive,
  RectCoordsDims,
  type Scene,
  type SceneElement,
  type SubScene,
  walkScene,
} from "../deps.ts";

// A part of a figure's own primitive drawn past its rect is a leftover where
// the figure names a cause of its floor, a slot or a sub-chart, and a part of
// an embedded figure's where that figure's measure named a cause, since each of
// those states the misfit whole; an annotation's is named always, since no fit
// counts an annotation. An annotation rect inside an element of a diagram is
// that element's and no annotation of the figure's. A figure below its floor
// names no slot or sub-chart, which its floor's cause states.
export function figureOverflowCauses(
  measured: Pick<
    MeasuredFigureBase<unknown>,
    "scene" | "floorOverflowCauses" | "bodyOverflowCauses"
  >,
): FigureOverflowCause[] {
  const { scene, floorOverflowCauses: floor } = measured;
  const frame = new RectCoordsDims(scene.frame);
  const elements = measured.bodyOverflowCauses.flatMap((cause) =>
    cause.where === "element" ? [cause] : []
  );
  const places = floor.length > 0
    ? []
    : measured.bodyOverflowCauses.filter((cause) => cause.where !== "element");
  const stated = new Set(elements.map((cause) => cause.element.key));
  const annotationRects = placedPrimitives(
    scene,
    (sub) => sub.holds === undefined,
  ).filter(({ primitive }) => primitive.type === "annotation-rect");
  const annotations = new Set(annotationRects.map((p) => p.primitive));
  const own = floor.length > 0 || places.length > 0 ? [] : placedPrimitives(
    scene,
    (sub) => sub.key === undefined || !stated.has(sub.key),
  ).filter(({ primitive }) => !annotations.has(primitive));
  return [
    ...floor,
    ...places,
    ...elements,
    ...[...own, ...annotationRects].flatMap(({ primitive, affine }) =>
      figureOverflow([primitive], frame, affine)
    ),
  ];
}

type PlacedPrimitive = { primitive: Primitive; affine: Affine };

// The primitives of the scene and, at any depth, of its sub-scenes that `reads`
// admits, each with the affine from its own scene's DU into the root's.
function placedPrimitives(
  scene: Scene,
  reads: (sub: SubScene) => boolean,
): PlacedPrimitive[] {
  return walkScene(withSubScenes(scene, reads)).flatMap(
    ({ element, affine }) =>
      isSubScene(element) ? [] : [{ primitive: element, affine }],
  );
}

function withSubScenes(
  scene: Scene,
  reads: (sub: SubScene) => boolean,
): Scene {
  return {
    ...scene,
    elements: scene.elements.flatMap((el): SceneElement[] => {
      if (!isSubScene(el)) {
        return [el];
      }
      return reads(el)
        ? [{ ...el, scene: withSubScenes(el.scene, reads) }]
        : [];
    }),
  };
}
