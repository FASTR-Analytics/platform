// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { PrimitiveItem, PrimitivePart, RectCoordsDims } from "./deps.ts";
import { isCustomElement } from "./types.ts";
import type { SceneElement } from "./types.ts";
import { customElementZ } from "./custom_elements.ts";

// What a click on a placed element reports: the item it stands for, the part
// it is, and the rect that reports it.
export type ElementHit = {
  item: PrimitiveItem;
  part: PrimitivePart;
  hitBounds: RectCoordsDims;
};

// The click rule: the topmost element with an identity whose hit rect holds
// the point, by z and then by paint order, among a lowered scene's elements.
// An element with no item is no candidate, so a click on it reports the
// element with an identity beneath it, if one is there.
export function findElementAt(
  placed: SceneElement[],
  x: number,
  y: number,
): ElementHit | undefined {
  let found: { z: number; hit: ElementHit } | undefined;
  for (const el of placed) {
    const hit = elementHit(el);
    if (hit === undefined || !hit.hitBounds.contains(x, y)) {
      continue;
    }
    const z = isCustomElement(el) ? customElementZ(el) : el.zIndex ?? 0;
    if (found === undefined || z >= found.z) {
      found = { z, hit };
    }
  }
  return found?.hit;
}

// A custom element is hit at its rect, as its body.
function elementHit(el: SceneElement): ElementHit | undefined {
  if (el.item === undefined) {
    return undefined;
  }
  return isCustomElement(el)
    ? { item: el.item, part: "body", hitBounds: el.rect }
    : { item: el.item, part: el.part, hitBounds: el.hitBounds };
}
