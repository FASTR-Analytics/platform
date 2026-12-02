// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { RectCoordsDims } from "./rect_coords_dims.ts";
import type { Pt, Rect } from "./types.ts";

export function unionRects(rects: Rect[]): Rect {
  if (rects.length === 0) {
    throw new Error("Cannot union an empty list of rects");
  }
  const box = rects.reduce(
    (b, r) => includePoint(includePoint(b, r.x, r.y), r.x + r.w, r.y + r.h),
    EMPTY_BOX,
  );
  return {
    x: box.minX,
    y: box.minY,
    w: box.maxX - box.minX,
    h: box.maxY - box.minY,
  };
}

export function unionRectCoordsDims(rects: RectCoordsDims[]): RectCoordsDims {
  return unionExtents(rects) ?? new RectCoordsDims({ x: 0, y: 0, w: 0, h: 0 });
}

export function unionExtents(
  rects: (RectCoordsDims | undefined)[],
): RectCoordsDims | undefined {
  const box = rects.reduce(
    (b, r) =>
      r === undefined
        ? b
        : includePoint(includePoint(b, r.x(), r.y()), r.rightX(), r.bottomY()),
    EMPTY_BOX,
  );
  return box.minX > box.maxX ? undefined : new RectCoordsDims({
    x: box.minX,
    y: box.minY,
    w: box.maxX - box.minX,
    h: box.maxY - box.minY,
  });
}

export function boundsOfPoints(pts: Pt[], pad: number): RectCoordsDims {
  if (pts.length === 0) {
    return new RectCoordsDims({ x: 0, y: 0, w: 0, h: 0 });
  }
  const box = pts.reduce((b, p) => includePoint(b, p.x, p.y), EMPTY_BOX);
  const minX = box.minX - pad;
  const minY = box.minY - pad;
  return new RectCoordsDims({
    x: minX,
    y: minY,
    w: box.maxX + pad - minX,
    h: box.maxY + pad - minY,
  });
}

export function insetRect(r: RectCoordsDims, inset: number): RectCoordsDims {
  return new RectCoordsDims({
    x: r.x() + inset,
    y: r.y() + inset,
    w: Math.max(0, r.w() - 2 * inset),
    h: Math.max(0, r.h() - 2 * inset),
  });
}

// Each bound is one pass, never Math.min(...xs): a detailed map area's vertex
// list overflows the call stack as spread arguments.
type Box = { minX: number; minY: number; maxX: number; maxY: number };

const EMPTY_BOX: Box = {
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
};

function includePoint(b: Box, x: number, y: number): Box {
  return {
    minX: Math.min(b.minX, x),
    minY: Math.min(b.minY, y),
    maxX: Math.max(b.maxX, x),
    maxY: Math.max(b.maxY, y),
  };
}
