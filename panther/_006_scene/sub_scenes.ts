// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { composeAffines, IDENTITY_AFFINE } from "./deps.ts";
import type { Affine, Primitive } from "./deps.ts";
import { isSubScene } from "./types.ts";
import type { Scene, SceneElement } from "./types.ts";

// The order renderScene paints a scene's elements in, a sub-scene as one, and
// the reverse of the order the hit index tries them in: by zIndex alone, a
// stable sort, so an element's primitives, emitted together at one z, stay
// together.
export function elementsInPaintOrder(scene: Scene): SceneElement[] {
  return scene.elements.toSorted((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
}

// Every element of a scene and of its sub-scenes, depth first in emitted
// order, a sub-scene before what it holds, each with the affine from its own
// scene's DU into the root's.
export function walkScene(
  scene: Scene,
): { element: SceneElement; affine: Affine }[] {
  return walkElements(scene.elements, IDENTITY_AFFINE);
}

// The primitives among them: what the scene draws, each with the affine from
// the DU of the scene that holds it into the root's.
export function walkPrimitives(
  scene: Scene,
): { primitive: Primitive; affine: Affine }[] {
  return walkScene(scene).flatMap(({ element, affine }) =>
    isSubScene(element) ? [] : [{ primitive: element, affine }]
  );
}

// Every key in the scene and in its sub-scenes, at any depth, made
// `<prefix>/<key>`. A sub-scene with no key keeps none.
export function prefixKeys(scene: Scene, prefix: string): Scene {
  return {
    ...scene,
    elements: scene.elements.map((el) =>
      isSubScene(el)
        ? {
          ...el,
          ...(el.key === undefined ? {} : { key: `${prefix}/${el.key}` }),
          scene: prefixKeys(el.scene, prefix),
        }
        : { ...el, key: `${prefix}/${el.key}` }
    ),
  };
}

function walkElements(
  elements: SceneElement[],
  affine: Affine,
): { element: SceneElement; affine: Affine }[] {
  return elements.flatMap((element) => [
    { element, affine },
    ...(isSubScene(element)
      ? walkElements(
        element.scene.elements,
        composeAffines(affine, element.affine),
      )
      : []),
  ]);
}
