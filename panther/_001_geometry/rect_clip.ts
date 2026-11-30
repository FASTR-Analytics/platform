// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isOverflow } from "./overflow.ts";
import { RectCoordsDims } from "./rect_coords_dims.ts";

// The part of `rcd` within `within`, collapsed onto the nearest edge of
// `within` along an axis where the two do not meet, so it always lies within
// `within`.
export function intersectRcd(
  rcd: RectCoordsDims,
  within: RectCoordsDims,
): RectCoordsDims {
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  const x0 = clamp(rcd.x(), within.x(), within.rightX());
  const x1 = clamp(rcd.rightX(), x0, within.rightX());
  const y0 = clamp(rcd.y(), within.y(), within.bottomY());
  const y1 = clamp(rcd.bottomY(), y0, within.bottomY());
  return new RectCoordsDims({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

// Each axis along which `rcd` reaches past `within` by more than rounding
// (isOverflow): `need` is the extent of the two together along it, and
// `available` the extent of `within`.
export function reachPastAxes(
  rcd: RectCoordsDims,
  within: RectCoordsDims,
): { axis: "height" | "width"; need: number; available: number }[] {
  const along = (
    axis: "height" | "width",
    start: number,
    end: number,
    withinStart: number,
    withinEnd: number,
  ) => {
    const need = Math.max(end, withinEnd) - Math.min(start, withinStart);
    const available = withinEnd - withinStart;
    return isOverflow(need, available) ? [{ axis, need, available }] : [];
  };
  return [
    ...along("height", rcd.y(), rcd.bottomY(), within.y(), within.bottomY()),
    ...along("width", rcd.x(), rcd.rightX(), within.x(), within.rightX()),
  ];
}

// `rcd` cut at `within` along each axis where it reaches past it, and as it
// is along any other, so a rect past `within` by rounding alone keeps its
// numbers.
export function cutRcd(
  rcd: RectCoordsDims,
  within: RectCoordsDims,
): RectCoordsDims {
  const axes = reachPastAxes(rcd, within).map((reach) => reach.axis);
  if (axes.length === 0) {
    return rcd;
  }
  const cut = intersectRcd(rcd, within);
  const [x, w] = axes.includes("width")
    ? [cut.x(), cut.w()]
    : [rcd.x(), rcd.w()];
  const [y, h] = axes.includes("height")
    ? [cut.y(), cut.h()]
    : [rcd.y(), rcd.h()];
  return new RectCoordsDims({ x, y, w, h });
}
