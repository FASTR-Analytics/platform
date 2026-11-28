// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { OverhangClearance } from "../types.ts";

// A sub-chart's slots along its category axis: where the axis starts, the
// sub-chart's left edge on a vertical chart and its top edge on a horizontal
// one, its category clearance at that start and at its end, each slot's
// extent, and whether its ticks stand at the slots' centres, with no grid line
// between them, or at their edges, with a grid line stroke before each slot
// and after the last.
export type SlotLayout = {
  axisStart: number;
  clearance: OverhangClearance;
  slotExtent: number;
  centered: boolean;
  gridLineStrokeWidth: number;
};

export const NO_CATEGORY_CLEARANCE: OverhangClearance = { start: 0, end: 0 };

// A place along the category axis, in slots from its start: slot k's leading
// edge stands at k, where its grid line is centred when the ticks stand at the
// slots' edges, and its centre at k + 0.5.
export function slotCoord(slots: SlotLayout, position: number): number {
  const stroke = slots.centered ? 0 : slots.gridLineStrokeWidth;
  return slots.axisStart + slots.clearance.start + stroke / 2 +
    position * (slots.slotExtent + stroke);
}

export function computeTotalGridLineStrokeWidth(
  nSlots: number,
  nTiersOrLanes: number,
  centered: boolean,
  gsw: number,
): number {
  return centered ? 0 : gsw * (nSlots + nTiersOrLanes);
}

export function computeSlotExtent(
  extent: number,
  nSlots: number,
  centered: boolean,
  gsw: number,
): number {
  return (extent - computeTotalGridLineStrokeWidth(nSlots, 1, centered, gsw)) /
    Math.max(1, nSlots);
}

// The extent along the category axis of a tier's or a lane's slots, the
// inverse of computeSlotExtent.
export function categoryAxisExtent(
  nSlots: number,
  slotExtent: number,
  centered: boolean,
  gsw: number,
): number {
  return nSlots * slotExtent +
    computeTotalGridLineStrokeWidth(nSlots, 1, centered, gsw);
}

// A data label's box along the category axis about the mark it stands on: the
// mark `position` slots from the axis's start and `offset` slot extents on
// from there, as a bar stands off its slot's centre in its bar group, and the
// box reaching `startExtent` toward the axis's start and `endExtent` toward
// its end.
export type CategoryAxisReach = {
  position: number;
  offset: number;
  startExtent: number;
  endExtent: number;
};

// A tier's or a lane's slots along the category axis, and the reaches of the
// labels its sub-charts draw.
export type CategoryAxisSlots = {
  nSlots: number;
  reaches: CategoryAxisReach[];
};

// A pane's category axis: the slots of its tiers or lanes along it, which
// share one slot extent and one category clearance, whether its ticks stand at
// the slots' centres, and whether it runs along the pane's width, as a
// vertical chart's does, or its height.
export type PaneCategoryAxisSlots = {
  tiersOrLanes: CategoryAxisSlots[];
  centered: boolean;
  along: "width" | "height";
};

type ReachPastEnds = OverhangClearance & {
  startRate: number;
  endRate: number;
};

// How far the labels reach past the start and the end of their tier's or
// lane's slots at a slot extent, and how fast each falls as the slots widen,
// its label's mark moving off that end at the rate its position and offset
// give.
function reachPastEnds(
  tiersOrLanes: CategoryAxisSlots[],
  slotExtent: number,
  centered: boolean,
  gsw: number,
): ReachPastEnds {
  const slots: SlotLayout = {
    axisStart: 0,
    clearance: NO_CATEGORY_CLEARANCE,
    slotExtent,
    centered,
    gridLineStrokeWidth: gsw,
  };
  return tiersOrLanes.reduce<ReachPastEnds>((past, { nSlots, reaches }) => {
    const extent = categoryAxisExtent(nSlots, slotExtent, centered, gsw);
    return reaches.reduce<ReachPastEnds>((pastOne, reach) => {
      const mark = slotCoord(slots, reach.position) + reach.offset * slotExtent;
      const rate = reach.position + reach.offset;
      const pastStart = reach.startExtent - mark;
      const pastEnd = mark + reach.endExtent - extent;
      return {
        ...(pastStart > pastOne.start
          ? { start: pastStart, startRate: rate }
          : { start: pastOne.start, startRate: pastOne.startRate }),
        ...(pastEnd > pastOne.end
          ? { end: pastEnd, endRate: nSlots - rate }
          : { end: pastOne.end, endRate: pastOne.endRate }),
      };
    }, past);
  }, { start: 0, end: 0, startRate: 0, endRate: 0 });
}

// The clearance tiers or lanes sharing one slot extent keep at each end of
// their slots for the labels at that extent.
export function categoryClearanceAt(
  tiersOrLanes: CategoryAxisSlots[],
  slotExtent: number,
  centered: boolean,
  gsw: number,
): OverhangClearance {
  const { start, end } = reachPastEnds(tiersOrLanes, slotExtent, centered, gsw);
  return { start, end };
}

// A pane's tiers or lanes along its category axis: their slots, and their
// grid line strokes, one before each slot and after each tier's or lane's
// last.
function slotsOf(
  pane: PaneCategoryAxisSlots,
  gsw: number,
): { nSlots: number; nTiersOrLanes: number; strokes: number } {
  const nSlots = pane.tiersOrLanes.reduce((n, slots) => n + slots.nSlots, 0);
  const nTiersOrLanes = pane.tiersOrLanes.length;
  return {
    nSlots,
    nTiersOrLanes,
    strokes: computeTotalGridLineStrokeWidth(
      nSlots,
      nTiersOrLanes,
      pane.centered,
      gsw,
    ),
  };
}

// The category clearances a pane's tiers or lanes take along its category
// axis at a slot extent, one at each end of each.
export function categoryClearancesAt(
  pane: PaneCategoryAxisSlots | undefined,
  slotExtent: number,
  gsw: number,
): number {
  if (pane === undefined) {
    return 0;
  }
  const { start, end } = categoryClearanceAt(
    pane.tiersOrLanes,
    slotExtent,
    pane.centered,
    gsw,
  );
  return pane.tiersOrLanes.length * (start + end);
}

// The extent a pane's tiers or lanes take along its category axis at a slot
// extent: their slots, and their category clearances.
export function categoryAxisExtentHolding(
  pane: PaneCategoryAxisSlots,
  slotExtent: number,
  gsw: number,
): number {
  const { nSlots, strokes } = slotsOf(pane, gsw);
  return nSlots * slotExtent + strokes +
    categoryClearancesAt(pane, slotExtent, gsw);
}

const MAX_NEWTON_STEPS = 64;
const SETTLED = 1e-9;

// The widest slot extent at which panes that share it, each its tiers or
// lanes and its own category clearance, take no more than `freeExtent`
// together. Each pane's extent is convex in the slot extent, its slots
// growing with it and its clearance a largest of lines falling with it, so
// Newton's steps down from the widest slots, each along the lines its labels
// at the ends lie on, stop at the widest that fit. Where narrower slots would
// take no less, or no slots fit, the slots narrow no further.
export function slotExtentHolding(
  panes: PaneCategoryAxisSlots[],
  freeExtent: number,
  gsw: number,
): number {
  const sizes = panes.map((pane) => slotsOf(pane, gsw));
  const nSlots = sizes.reduce((n, size) => n + size.nSlots, 0);
  const strokes = sizes.reduce((total, size) => total + size.strokes, 0);
  const step = (slotExtent: number, round: number): number => {
    const { clearances, rates } = panes.reduce(
      (sum, pane, i_pane) => {
        const past = reachPastEnds(
          pane.tiersOrLanes,
          slotExtent,
          pane.centered,
          gsw,
        );
        const nTiersOrLanes = sizes[i_pane].nTiersOrLanes;
        return {
          clearances: sum.clearances + nTiersOrLanes * (past.start + past.end),
          rates: sum.rates +
            nTiersOrLanes *
              ((past.start > 0 ? past.startRate : 0) +
                (past.end > 0 ? past.endRate : 0)),
        };
      },
      { clearances: 0, rates: 0 },
    );
    const excess = nSlots * slotExtent + strokes + clearances - freeExtent;
    const slope = nSlots - rates;
    return excess <= SETTLED || slope <= 0 || slotExtent === 0 ||
        round === MAX_NEWTON_STEPS
      ? slotExtent
      : step(Math.max(0, slotExtent - excess / slope), round + 1);
  };
  return step(Math.max(0, (freeExtent - strokes) / Math.max(1, nSlots)), 0);
}

// The category clearance of a pane's tiers or lanes that take `freeExtent`
// together: the least that holds every label inside its sub-chart, at the
// widest slots that leave room for it. Where no slots leave room for it, the
// clearance takes the room the narrowest slots leave, in proportion at each
// end.
export function measureCategoryClearance(
  pane: PaneCategoryAxisSlots,
  freeExtent: number,
  gsw: number,
): OverhangClearance {
  const { nSlots, nTiersOrLanes, strokes } = slotsOf(pane, gsw);
  if (nTiersOrLanes === 0) {
    return NO_CATEGORY_CLEARANCE;
  }
  const slotExtent = slotExtentHolding([pane], freeExtent, gsw);
  const { start, end } = categoryClearanceAt(
    pane.tiersOrLanes,
    slotExtent,
    pane.centered,
    gsw,
  );
  const room = Math.max(
    0,
    (freeExtent - nSlots * slotExtent - strokes) / nTiersOrLanes,
  );
  return start + end <= room
    ? { start, end }
    : { start: room * start / (start + end), end: room * end / (start + end) };
}
