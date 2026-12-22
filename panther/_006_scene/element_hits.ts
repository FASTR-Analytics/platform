// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { affineRect, composeAffines } from "./deps.ts";
import type {
  Affine,
  PrimitiveItem,
  PrimitivePart,
  RectCoordsDims,
} from "./deps.ts";
import { isSubScene } from "./types.ts";
import type { SceneElement, SubScene } from "./types.ts";

// What a click on an element reports: the item it stands for, the part it is,
// and the rect that reports it, in the DU of the point; and, for a sub-scene,
// what is hit inside it, where something is.
export type ElementHit = {
  item: PrimitiveItem;
  part: PrimitivePart;
  hitBounds: RectCoordsDims;
  inner?: ElementHit;
};

// The click rule: the topmost element with an identity whose hit rect holds
// the point, by z and then by paint order, a sub-scene at its one z. `affine`
// maps the elements' DU into the DU of the point. An element with no item, or
// with no part, is no candidate, so a click on it reports the element with an
// identity beneath it, if one is there; a sub-scene with none stands for
// nothing, so what is hit inside it is the hit.
export function findElementAt(
  elements: SceneElement[],
  affine: Affine,
  x: number,
  y: number,
): ElementHit | undefined {
  let found: { z: number; hit: ElementHit } | undefined;
  for (const el of elements) {
    const hit = elementHit(el, affine, x, y);
    if (hit === undefined) {
      continue;
    }
    const z = el.zIndex ?? 0;
    if (found === undefined || z >= found.z) {
      found = { z, hit };
    }
  }
  return found?.hit;
}

function elementHit(
  el: SceneElement,
  affine: Affine,
  x: number,
  y: number,
): ElementHit | undefined {
  if (isSubScene(el) && el.item === undefined) {
    return hitInside(el, affine, x, y);
  }
  if (el.item === undefined || el.part === undefined) {
    return undefined;
  }
  const hitBounds = affineRect(affine, el.hitBounds);
  if (!hitBounds.contains(x, y)) {
    return undefined;
  }
  const inner = isSubScene(el) ? hitInside(el, affine, x, y) : undefined;
  return {
    item: el.item,
    part: el.part,
    hitBounds,
    ...(inner === undefined ? {} : { inner }),
  };
}

function hitInside(
  { scene, affine: own }: SubScene,
  affine: Affine,
  x: number,
  y: number,
): ElementHit | undefined {
  return findElementAt(scene.elements, composeAffines(affine, own), x, y);
}
