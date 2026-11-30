// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getAlignedX, getAlignedY } from "./alignment.ts";
import type { AlignH, AlignV } from "./alignment.ts";
import { Coordinates } from "./coordinates.ts";
import { RectCoordsDims } from "./rect_coords_dims.ts";
import type { RectCoordsDimsOptions } from "./rect_coords_dims.ts";

export function getRectAlignmentCoords(
  bounds: RectCoordsDimsOptions,
  alignH: AlignH,
  alignV: AlignV,
): Coordinates {
  const rcd = new RectCoordsDims(bounds);
  return new Coordinates({
    x: getAlignedX(rcd.x(), rcd.w(), alignH),
    y: getAlignedY(rcd.y(), rcd.h(), alignV),
  });
}
