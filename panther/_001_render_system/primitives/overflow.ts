// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RectCoordsDims } from "../deps.ts";
import type { PrimitiveItem, PrimitivePart } from "./identity.ts";
import { getDrawnParts } from "./parts.ts";
import type { Primitive } from "./types.ts";
import { reachPastAxes } from "./utils.ts";

// A part of a primitive drawn past its figure's rect along one axis: `need` is
// the extent of the figure's rect and the part together, `available` the
// figure's rect's.
export type FigureOverflowCause = {
  primitive: { key: string; type: Primitive["type"]; item?: PrimitiveItem };
  part: PrimitivePart;
  axis: "height" | "width";
  need: number;
  available: number;
};

// Each part is measured as it is drawn: a mark's cut at its plot area, so a
// value past a fixed bound overflows nothing, and every other part whole.
export function figureOverflow(
  primitives: Primitive[],
  figureRcd: RectCoordsDims,
): FigureOverflowCause[] {
  return primitives.flatMap((p) => {
    const primitive = p.item === undefined
      ? { key: p.key, type: p.type }
      : { key: p.key, type: p.type, item: p.item };
    return getDrawnParts(p).flatMap(({ part, extent }) =>
      reachPastAxes(extent, figureRcd).map((reach) => ({
        primitive,
        part,
        ...reach,
      }))
    );
  });
}
