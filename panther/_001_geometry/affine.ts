// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { RectCoordsDims } from "./rect_coords_dims.ts";
import type { Affine, Pt } from "./types.ts";

export const IDENTITY_AFFINE: Affine = { sf: 1, origin: { x: 0, y: 0 } };

// outer ∘ inner: what maps the inner scene's DU into the outer's parent's.
export function composeAffines(outer: Affine, inner: Affine): Affine {
  return {
    sf: outer.sf * inner.sf,
    origin: applyAffine(outer, inner.origin),
  };
}

export function applyAffine(affine: Affine, pt: Pt): Pt {
  return {
    x: affine.origin.x + affine.sf * pt.x,
    y: affine.origin.y + affine.sf * pt.y,
  };
}

export function unapplyAffine(affine: Affine, pt: Pt): Pt {
  return {
    x: (pt.x - affine.origin.x) / affine.sf,
    y: (pt.y - affine.origin.y) / affine.sf,
  };
}

export function affineRect(
  affine: Affine,
  rect: RectCoordsDims,
): RectCoordsDims {
  return new RectCoordsDims({
    ...applyAffine(affine, { x: rect.x(), y: rect.y() }),
    w: affine.sf * rect.w(),
    h: affine.sf * rect.h(),
  });
}
