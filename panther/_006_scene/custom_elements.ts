// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Z_INDEX } from "./deps.ts";
import type { FigureOverflowCause, Primitive, RenderContext } from "./deps.ts";
import { isCustomElement } from "./types.ts";
import type { CustomElement, SceneElement } from "./types.ts";

type ElementCause = Extract<FigureOverflowCause, { where: "element" }>;

// The lowered scene's primitives, each custom element replaced by what its
// draw paints at its placed rect at sf, and the overflow causes the draws
// return, each wrapped as an "element" cause naming its element.
export function drawCustomElements(
  rc: RenderContext,
  placed: SceneElement[],
  sf: number,
): {
  primitives: Primitive[];
  overflowCauses: ElementCause[];
} {
  const drawn = placed.map((el) =>
    isCustomElement(el)
      ? drawCustom(rc, el, sf)
      : { primitives: [el], overflowCauses: [] }
  );
  return {
    primitives: drawn.flatMap((d) => d.primitives),
    overflowCauses: drawn.flatMap((d) => d.overflowCauses),
  };
}

// The z a custom element's draw paints at.
export function customElementZ(el: CustomElement): number {
  return el.zIndex ?? Z_INDEX.DIAGRAM_ELEMENT;
}

// The draw's primitives all take the element's z, in the draw's own z order,
// so the element paints as a unit: an embedded chart's grid (z 100) would
// otherwise sort under a region (z 470) and vanish. Its primitives are keyed
// under the element's key, its place in the scene, which no other element's
// key starts with, and each cause it returns is wrapped under the element's
// key and item, keeping its own keys, which name parts against the rect the
// draw was given.
function drawCustom(
  rc: RenderContext,
  el: CustomElement,
  sf: number,
): {
  primitives: Primitive[];
  overflowCauses: ElementCause[];
} {
  const z = customElementZ(el);
  const drawing = el.draw(rc, el.rect, sf);
  const primitives = drawing.primitives
    .slice()
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    .map((p) => ({ ...p, key: `${el.key}/${p.key}`, zIndex: z }));
  const element = el.item === undefined
    ? { key: el.key }
    : { key: el.key, item: el.item };
  return {
    primitives: inGroup(el.key, el.opacity, primitives),
    overflowCauses: drawing.overflowCauses.map((cause) => ({
      where: "element" as const,
      element,
      cause,
    })),
  };
}

// An element's opacity lands on every primitive its draw paints, with the
// element's key as the group, so the renderer composites them as one layer;
// a primitive's own opacity multiplies into it.
function inGroup(
  key: string,
  alpha: number | undefined,
  primitives: Primitive[],
): Primitive[] {
  if (alpha === undefined) {
    return primitives;
  }
  return primitives.map((p) => ({
    ...p,
    group: key,
    opacity: alpha * (p.opacity ?? 1),
  }));
}
