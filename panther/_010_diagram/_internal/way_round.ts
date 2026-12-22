// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { Pt, Rect } from "../deps.ts";

// What a connector may not run through, and how far it keeps from it where
// there is room.
export type Barrier = { rect: Rect; clearance: number };

// `endSegment` is the least length drawn at each end, where the way allows it. A
// way that keeps `within` an extent and that length at both ends is taken
// before one that does not.
export type WayRules = {
  endSegment: number;
  within?: { axis: "x" | "y"; start: number; end: number };
};

// Closer than this, a line along a rect's edge does not run through it.
const EDGE_EPS = 1e-6;

// The shares of its clearance a way may keep from every barrier, and what it
// pays, in DU, for each leg, for each that keeps none of its clearance, more than
// a closer turn saves, and for an end drawn shorter than the least.
const CLEARANCE_SHARES = [1, 1 / 2, 1 / 4, 1 / 8];
const LEG_COST = 10;
const CLOSENESS_COST = 25;
const SHORT_END_COST = 80;

export function runsThrough(points: Pt[], r: Rect): boolean {
  return points.some((p, i) =>
    i > 0 && insideOf(points[i - 1], p, grown(r, -EDGE_EPS)) !== undefined
  );
}

// The path with each leg that runs through a barrier led round it at any
// angle. A leg with no way round is left as it is, and so is the part of one
// that lies in a barrier holding its end, a box it is aimed at the centre of. A
// point between the path's ends that a barrier holds is moved clear of it.
export function ledRound(
  asked: Pt[],
  barriers: Barrier[],
  rules: WayRules,
): Pt[] {
  const points = asked.map((p, i) =>
    i === 0 || i === asked.length - 1 ? p : clearOf(p, barriers)
  );
  return points.flatMap((to, i) =>
    i === 0 ? [to] : wayRound([points[i - 1], to], barriers, rules, {
      stops: (met) =>
        met.flatMap(({ x, y, w, h }) => [
          { x, y },
          { x: x + w, y },
          { x, y: y + h },
          { x: x + w, y: y + h },
        ]),
      isLeg: () => true,
    }).slice(1)
  );
}

// The same for a path of legs along x and y: led round as a whole, turning on
// the lines `turnsAt` gives across `axis`, first those that come first, or
// beside what is in its way.
export function ledRoundSquare(
  points: Pt[],
  barriers: Barrier[],
  rules: WayRules,
  axis: "x" | "y",
  turnsAt: number[],
): Pt[] {
  const across = axis === "x" ? "y" : "x";
  const edgesOf = (rects: Rect[], of: "x" | "y") =>
    rects.flatMap((r) => of === "x" ? [r.x, r.x + r.w] : [r.y, r.y + r.h]);
  return wayRound(points, barriers, rules, {
    stops: (met) => {
      const columns = [
        points[0][across],
        points[points.length - 1][across],
        ...edgesOf(met, across),
      ];
      return [...turnsAt, ...edgesOf(met, axis)].flatMap((along) =>
        columns.map((c) =>
          axis === "x" ? { x: along, y: c } : { x: c, y: along }
        )
      );
    },
    isLeg: (a, b) => a.x === b.x || a.y === b.y,
  });
}

// The nearest place to `p` that no barrier holds, straight out of one that
// holds it; `p` where there is none.
function clearOf(p: Pt, barriers: Barrier[]): Pt {
  const holders = barriers.filter((b) => holds(b.rect, p));
  if (holders.length === 0) {
    return p;
  }
  for (const share of CLEARANCE_SHARES) {
    const places = holders.flatMap(({ rect, clearance }) => {
      const { x, y, w, h } = grown(rect, clearance * share);
      return [{ ...p, x }, { ...p, x: x + w }, { ...p, y }, { ...p, y: y + h }];
    }).filter((at) => barriers.every((b) => !holds(b.rect, at)));
    if (places.length > 0) {
      return places.reduce((a, b) =>
        distanceBetween(p, b) < distanceBetween(p, a) ? b : a
      );
    }
  }
  return p;
}

type WayKind = {
  // Where a way may turn, given the barriers it has met, each grown by the
  // clearance it is to keep.
  stops: (met: Rect[]) => Pt[];
  isLeg: (a: Pt, b: Pt) => boolean;
};

type Way = { points: Pt[]; cost: number };

// The path as asked where it runs through nothing, or else the cheapest way
// between its ends; as asked where there is none.
function wayRound(
  asked: Pt[],
  barriers: Barrier[],
  rules: WayRules,
  kind: WayKind,
): Pt[] {
  const from = asked[0];
  const to = asked[asked.length - 1];
  if (barriers.every(({ rect }) => !isMet(asked, rect, rect, from, to))) {
    return asked;
  }
  const { within } = rules;
  for (const isKept of within === undefined ? [false] : [true, false]) {
    const stopsIn = (met: Rect[]) =>
      kind.stops(met).filter((p) =>
        !isKept || within === undefined ||
        (p[within.axis] >= within.start && p[within.axis] <= within.end)
      );
    const ways = CLEARANCE_SHARES.flatMap((share) => {
      const way = wayAt(from, to, barriers, share, {
        length: rules.endSegment,
        cost: isKept ? Infinity : SHORT_END_COST,
      }, { ...kind, stops: stopsIn });
      return way ?? [];
    });
    if (ways.length > 0) {
      return ways.reduce((a, b) => b.cost < a.cost ? b : a).points;
    }
  }
  return asked;
}

// The cheapest way at one share of the clearances. It is looked for round the
// barriers met so far, and again with each it then runs through, until it runs
// through none, so a barrier off the way costs nothing.
function wayAt(
  from: Pt,
  to: Pt,
  barriers: Barrier[],
  share: number,
  shortEnd: { length: number; cost: number },
  kind: WayKind,
): Way | undefined {
  // An end closer to a barrier than its clearance would lie in it.
  const walls = barriers.map(({ rect, clearance }) => ({
    rect,
    turnsAt: grown(rect, clearance * share),
    wall: grown(
      rect,
      Math.min(clearance * share, distanceTo(rect, from), distanceTo(rect, to)),
    ),
  }));
  const holders = barriers.map((b) => b.rect).filter((r) =>
    holds(r, from) || holds(r, to)
  );
  const costOf = (a: Pt, b: Pt): number => {
    const length = distanceBetween(a, b);
    const drawn = holders.reduce((l, r) => {
      const inside = insideOf(a, b, r);
      return inside === undefined ? l : l - length * (inside[1] - inside[0]);
    }, length);
    const isEnd = a === from || b === to;
    return length + LEG_COST + CLOSENESS_COST * (1 - share) +
      (isEnd && drawn < shortEnd.length ? shortEnd.cost : 0);
  };
  const met = new Set<(typeof walls)[number]>();
  while (true) {
    const way = cheapest(
      [from, ...kind.stops([...met].map((w) => w.turnsAt)), to],
      costOf,
      (a, b) =>
        kind.isLeg(a, b) &&
        [...met].every(({ rect, wall }) =>
          !isMet([a, b], wall, rect, from, to)
        ),
    );
    if (way === undefined) {
      return undefined;
    }
    const inWay = walls.filter((w) =>
      !met.has(w) && isMet(way.points, w.wall, w.rect, from, to)
    );
    if (inWay.length === 0) {
      return way;
    }
    inWay.forEach((w) => met.add(w));
  }
}

// Whether a path runs through a barrier's wall, but for the leg at an end of
// the way that the barrier itself holds.
function isMet(
  points: Pt[],
  wall: Rect,
  rect: Rect,
  from: Pt,
  to: Pt,
): boolean {
  return points.slice(1).some((b, i) => {
    const a = points[i];
    const isHeld = (a === from && holds(rect, from)) ||
      (b === to && holds(rect, to));
    return !isHeld && runsThrough([a, b], wall);
  });
}

// The cheapest way from the first point to the last through any of the others,
// the earlier of two that cost the same.
function cheapest(
  points: Pt[],
  costOf: (a: Pt, b: Pt) => number,
  isClear: (a: Pt, b: Pt) => boolean,
): Way | undefined {
  const last = points.length - 1;
  const costs = points.map((_, i) => i === 0 ? 0 : Infinity);
  const previous = points.map(() => 0);
  const open = new Set(points.keys());
  while (open.has(last)) {
    let next = last;
    for (const i of open) {
      if (costs[i] < costs[next]) {
        next = i;
      }
    }
    if (costs[next] === Infinity) {
      return undefined;
    }
    open.delete(next);
    for (const i of open) {
      const cost = costs[next] + costOf(points[next], points[i]);
      if (cost < costs[i] - EDGE_EPS && isClear(points[next], points[i])) {
        costs[i] = cost;
        previous[i] = next;
      }
    }
  }
  const way = [points[last]];
  for (let i = last; i !== 0; i = previous[i]) {
    way.unshift(points[previous[i]]);
  }
  return { points: way, cost: costs[last] };
}

function holds(r: Rect, p: Pt): boolean {
  return p.x > r.x + EDGE_EPS && p.x < r.x + r.w - EDGE_EPS &&
    p.y > r.y + EDGE_EPS && p.y < r.y + r.h - EDGE_EPS;
}

export function grown(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by };
}

function distanceBetween(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function distanceTo(r: Rect, p: Pt): number {
  const dx = Math.max(r.x - p.x, 0, p.x - r.x - r.w);
  const dy = Math.max(r.y - p.y, 0, p.y - r.y - r.h);
  return Math.hypot(dx, dy);
}

// The part of the way from `a` to `b` that lies in `r`, as two shares of it.
function insideOf(a: Pt, b: Pt, r: Rect): [number, number] | undefined {
  const x = shareWithin(a.x, b.x, r.x, r.x + r.w);
  const y = shareWithin(a.y, b.y, r.y, r.y + r.h);
  if (x === undefined || y === undefined) {
    return undefined;
  }
  const start = Math.max(x[0], y[0]);
  const end = Math.min(x[1], y[1]);
  return start < end ? [start, end] : undefined;
}

// The same along one axis, between `low` and `high`.
export function shareWithin(
  a: number,
  b: number,
  low: number,
  high: number,
): [number, number] | undefined {
  if (a === b) {
    return a > low && a < high ? [0, 1] : undefined;
  }
  const ends = [(low - a) / (b - a), (high - a) / (b - a)];
  const start = Math.max(0, Math.min(...ends));
  const end = Math.min(1, Math.max(...ends));
  return start < end ? [start, end] : undefined;
}
