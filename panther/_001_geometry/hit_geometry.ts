// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Pt } from "./types.ts";

// Each ring closes on its first point. A point is inside where a ray from it
// crosses the rings an odd number of times, so one in a ring within a ring is
// in a hole.
export function pointInPolygonEvenOdd(point: Pt, rings: Pt[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (
        (a.y > point.y) !== (b.y > point.y) &&
        point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)
      ) {
        inside = !inside;
      }
    }
  }
  return inside;
}

// To the nearest point of its segments: a polyline of fewer than two points
// has none, so it is infinitely far.
export function distanceToPolyline(point: Pt, points: Pt[]): number {
  let nearest = Infinity;
  for (let i = 1; i < points.length; i++) {
    nearest = Math.min(
      nearest,
      distanceToSegment(point, points[i - 1], points[i]),
    );
  }
  return nearest;
}

function distanceToSegment(point: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0
    ? 0
    : ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}
