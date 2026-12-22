// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { pullBack } from "../deps.ts";
import type { DiagramSide, MergedDiagramStyle, Pt, Rect } from "../deps.ts";
import type { DiagramPort } from "../types.ts";

export function edgePointOf(r: Rect, side: DiagramSide, t: number): Pt {
  switch (side) {
    case "top":
      return { x: r.x + r.w * t, y: r.y };
    case "bottom":
      return { x: r.x + r.w * t, y: r.y + r.h };
    case "left":
      return { x: r.x, y: r.y + r.h * t };
    case "right":
      return { x: r.x + r.w, y: r.y + r.h * t };
  }
}

// A connector's points from rect `a` at `aPort` to rect `b` at `bPort`, each
// end on its rect's edge. Each end is aimed at its port's point on a side or
// at its rect's centre, and `turns` gives the points the route turns through
// from the two aims, none for a straight route. A side port's end is its aim;
// a centre port's is where the ray from the centre toward the route's next
// point (for a straight route, the other end's aim) leaves the rect.
export function connectorPoints(
  a: Rect,
  aPort: DiagramPort,
  b: Rect,
  bPort: DiagramPort,
  turns: (aimA: Pt, aimB: Pt) => Pt[] = () => [],
): Pt[] {
  const aimA = aimOf(a, aPort);
  const aimB = aimOf(b, bPort);
  const between = turns(aimA, aimB);
  return [
    endOf(a, aPort, aimA, between[0] ?? aimB),
    ...between,
    endOf(b, bPort, aimB, between.at(-1) ?? aimA),
  ];
}

function aimOf(r: Rect, port: DiagramPort): Pt {
  return port === "center"
    ? { x: r.x + r.w / 2, y: r.y + r.h / 2 }
    : edgePointOf(r, port.side, port.t ?? 0.5);
}

function endOf(r: Rect, port: DiagramPort, aim: Pt, toward: Pt): Pt {
  return port === "center" ? exitPoint(r, aim, toward) : aim;
}

// Where the ray from `p`, inside `r`, toward `toward` leaves `r`, set on the
// edge it crosses; `p` where the two coincide.
function exitPoint(r: Rect, p: Pt, toward: Pt): Pt {
  const dx = toward.x - p.x;
  const dy = toward.y - p.y;
  if (dx === 0 && dy === 0) {
    return p;
  }
  const edgeX = dx > 0 ? r.x + r.w : r.x;
  const edgeY = dy > 0 ? r.y + r.h : r.y;
  const kx = dx === 0 ? Number.POSITIVE_INFINITY : (edgeX - p.x) / dx;
  const ky = dy === 0 ? Number.POSITIVE_INFINITY : (edgeY - p.y) / dy;
  return kx <= ky
    ? { x: edgeX, y: p.y + dy * kx }
    : { x: p.x + dx * ky, y: edgeY };
}

// The least length of a turning connector's segment at a node: the longer
// connector gap, which is trimmed off it, and a head, so a head is drawn on a
// straight line and not on the turn.
export function minEndSegmentOf(s: MergedDiagramStyle): number {
  const { gap, headSize } = s.connectors;
  return Math.max(gap.start, gap.end) + headSize;
}

// Along each end segment, so the trim needs no node side and holds for every
// route.
export function trimByConnectorGap(
  pts: Pt[],
  gap: MergedDiagramStyle["connectors"]["gap"],
): Pt[] {
  return pullBack(pullBack(pts, gap.start, "start"), gap.end, "end");
}
