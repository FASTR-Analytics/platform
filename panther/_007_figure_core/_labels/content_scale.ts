// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isOverflow } from "../deps.ts";
import type { Dimensions, RectCoordsDims } from "../deps.ts";

// The label-budget solver: the largest content scale s at which content plus
// its outside labels fit a pie's slot or a map's sub-chart. `fits` is injected — each figure derives it
// from its own outside placer's extents — so the solver stays pure and
// canvas-free.
//
// W(s)/H(s) are NOT assumed monotone in s: label terms have slope cos(θ) or 0,
// and pie's flank edge cx ± √(s² − dy²) is concave, so the feasible set can be
// a union of intervals. The solver scans downward from sMax before bisecting;
// any feasible interval wider than the scan step is never stepped over. Sized so
// the step stays comfortably below the content legibility floor (~21 DU pie
// radius) for realistic pies and maps.
export const SOLVE_SCAN_STEPS = 64;

// Bracket width at which bisection stops. Matches the codebase's convergence
// precedent (computeChartIdealHeightByMeasure, chart_size_helpers.ts).
export const SOLVE_TOLERANCE_DU = 0.5;

// Union bbox of (content at s) ∪ (label boxes the placer produces at s),
// measured outward from the content centre.
export type DirectionalExtents = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type ContentScaleResult =
  | { kind: "ok"; s: number }
  // Nothing in [sFloor, sMax] fits: the figure draws at its floor, past its
  // host.
  | { kind: "infeasible" };

// The whole scale decision, owned in one place so pie and map cannot drift on
// a rule they share. `solved` is the label solve's answer, or undefined when
// the figure had no outside labels to solve for — owning that path is the
// point: a clamp that lives inside an `outside.length > 0` branch never
// reaches an unlabelled figure, which is how a pie with no outside labels was
// never floored at all.
//
// The contract, in full:
//   solved === undefined         -> max(s0, sFloor)
//   solved.kind === "ok"         -> max(solved.s, sFloor)
//   solved.kind === "infeasible" -> sFloor
//
// The max on the "ok" line is not redundant: solveContentScale returns sMax
// un-floored from its degenerate sMax <= sFloor branch below, which is
// precisely the squeezed case the floor exists for. The returned s may
// therefore EXCEED what fits the slot or sub-chart (s > s0, or s above the label
// solve's answer) — legibility beats frame; the figure names how far past its
// host it reaches (hostOverflowAxes) rather than clipping (a clipped disc
// reads as a different shape).
export function resolveFlooredContentScale(
  { s0, sFloor, solved }: {
    s0: number;
    sFloor: number;
    solved: ContentScaleResult | undefined;
  },
): number {
  if (solved === undefined) {
    return Math.max(s0, sFloor);
  }
  if (solved.kind === "ok") {
    return Math.max(solved.s, sFloor);
  }
  return sFloor;
}

// The axes along which a pie or a map is larger than its host, height then
// width: its content with its outside labels, as `extents` reach from its
// centre, and no less than its largest inside label box, which is kept inside
// its host by moving it, never by shrinking the content.
export function hostOverflowAxes(
  hostRcd: RectCoordsDims,
  extents: DirectionalExtents,
  insideLabelBoxes: Dimensions[],
): { axis: "height" | "width"; need: number; available: number }[] {
  const axes = [
    {
      axis: "height" as const,
      need: Math.max(
        extents.top + extents.bottom,
        ...insideLabelBoxes.map((box) => box.h()),
      ),
      available: hostRcd.h(),
    },
    {
      axis: "width" as const,
      need: Math.max(
        extents.left + extents.right,
        ...insideLabelBoxes.map((box) => box.w()),
      ),
      available: hostRcd.w(),
    },
  ];
  return axes.filter(({ need, available }) => isOverflow(need, available));
}

export function solveContentScale(
  fits: (s: number) => boolean,
  sFloor: number,
  sMax: number,
): ContentScaleResult {
  // Degenerate domain: the label-free scale is at or below the floor. The
  // solver itself never lifts a scale (resolveFlooredContentScale owns the
  // floor clamp), so sMax is the only candidate here.
  if (sMax <= sFloor) {
    return fits(sMax) ? { kind: "ok", s: sMax } : { kind: "infeasible" };
  }
  if (fits(sMax)) {
    return { kind: "ok", s: sMax };
  }

  // Scan downward for the largest fitting sample, sFloor included as the last
  // one. The floor is NOT assumed to fit: under nearest-point placement
  // shrinking `s` shortens the track while the label footprints stay fixed in
  // DU, so the feasible set can be an interval that excludes the floor entirely — a
  // pie can be placeable at radius 190 and unplaceable at 21. Bailing on
  // `!fits(sFloor)` (as this did) reported such a pie infeasible without ever
  // looking at the interval, which sent every one of them to the fallback placer.
  const step = (sMax - sFloor) / SOLVE_SCAN_STEPS;
  let found: number | undefined;
  let hi = sMax;
  for (let i = 1; i <= SOLVE_SCAN_STEPS; i++) {
    const s = i === SOLVE_SCAN_STEPS ? sFloor : sMax - i * step;
    if (fits(s)) {
      found = s;
      hi = sMax - (i - 1) * step;
      break;
    }
  }
  // Nothing in [sFloor, sMax] fits: the figure draws at its floor, past its
  // host.
  if (found === undefined) {
    return { kind: "infeasible" };
  }
  let lo = found;

  // Bisect the bracket [lo fits, hi does not] onto the boundary. lo keeps the
  // fits invariant, so the returned s always fits.
  while (hi - lo > SOLVE_TOLERANCE_DU) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { kind: "ok", s: lo };
}
