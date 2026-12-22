// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { affineRect, IDENTITY_AFFINE, reachPastAxes } from "../deps.ts";
import type { Affine, RectCoordsDims } from "../deps.ts";
import type { PrimitiveItem, PrimitivePart } from "./identity.ts";
import { getDrawnParts } from "./parts.ts";
import type { Primitive } from "./types.ts";

// What does not fit a measured figure's rect, where, and along which axis:
// `need` is the room it needs and `available` the room it has.
export type FigureOverflowCause =
  // The figure at its floor scale: `need` states one rect it fits, its settled
  // minimum width and its height at that width. `members` is there where the
  // need is made of members laid end to end along the axis, a table's columns
  // or rows or a chart's slots, and their extent sets it: `count` of them, of
  // which any `fitCount` fit `available`.
  | {
    where: "figure";
    axis: "height" | "width";
    need: number;
    available: number;
    members?: { count: number; fitCount: number };
  }
  // A pie in its slot, or a map in its sub-chart, with its outside labels and
  // no less than its largest inside label box. A figure of one pie or one map
  // splits no dimension, so its cause has no item.
  | {
    where: "slot" | "sub-chart";
    item?: PrimitiveItem;
    axis: "height" | "width";
    need: number;
    available: number;
  }
  // A part of a primitive drawn past the figure's rect: `need` is the extent
  // of the figure's rect and the part together.
  | {
    where: "primitive";
    primitive: { key: string; type: Primitive["type"]; item?: PrimitiveItem };
    part: PrimitivePart;
    axis: "height" | "width";
    need: number;
    available: number;
  }
  // A cause of a figure embedded in a diagram, as its own measure names it, in
  // its own DU against the rect it was measured in. The element is named as a
  // primitive is: by the key lowering gave it, under which everything it holds
  // is keyed, and by its item where its author gave one.
  | {
    where: "element";
    element: { key: string; item?: PrimitiveItem };
    cause: FigureOverflowCause;
  };

// Each part is measured as it is drawn: a mark's cut at its plot area, so a
// value past a fixed bound overflows nothing, and every other part whole.
// `affine` maps the primitives' DU into the figure's, which is theirs when it
// is absent.
export function figureOverflow(
  primitives: Primitive[],
  figureRcd: RectCoordsDims,
  affine: Affine = IDENTITY_AFFINE,
): Extract<FigureOverflowCause, { where: "primitive" }>[] {
  return primitives.flatMap((p) => {
    const primitive = p.item === undefined
      ? { key: p.key, type: p.type }
      : { key: p.key, type: p.type, item: p.item };
    return getDrawnParts(p).flatMap(({ part, extent }) =>
      reachPastAxes(affineRect(affine, extent), figureRcd).map((reach) => ({
        where: "primitive" as const,
        primitive,
        part,
        ...reach,
      }))
    );
  });
}
