// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { OverhangClearance } from "../types.ts";

// A category axis's tick labels stand beside its ticks, which run alongside
// them, where the ticks stand at the slots' edges, and past the ticks' ends
// where a tick stands at a label's centre or a label is longer along the
// axis than the room it is centred in and so would cross the ticks at its
// edges: the whole row moves, so it stays straight.
export function tickLabelsStandPastTicks(
  tickPosition: CategoryAxisMarking["tickPosition"],
  aLabelCrossesATick: boolean,
): boolean {
  return tickPosition === "center" || aLabelCrossesATick;
}

// How far a category axis's tick labels stand from its axis line: the tick
// label gap, past the ticks' ends where they stand there.
export function tickLabelDistance(
  axisStyle: { tickLength: number; tickLabelGap: number },
  tickLabelsPastTicks: boolean,
): number {
  return axisStyle.tickLabelGap +
    (tickLabelsPastTicks ? axisStyle.tickLength : 0);
}

// Across a category axis from its axis line its ticks run their length and
// its tick labels, `labelsExtent` across, stand at their distance, beside the
// ticks or past them, so together they take the longer of the two.
export function ticksAndTickLabelsExtent(
  axisStyle: { tickLength: number; tickLabelGap: number },
  tickLabelsPastTicks: boolean,
  labelsExtent: number,
): number {
  return Math.max(
    axisStyle.tickLength,
    tickLabelDistance(axisStyle, tickLabelsPastTicks) + labelsExtent,
  );
}

// An end of a tier's or a lane's slots: its start, the sub-chart's left on a
// vertical chart and its top on a horizontal one, or its end.
export type CategoryAxisEnd = "start" | "end";

// Whether each end of a tier's or a lane's slots is flush.
export type FlushEnds = Record<CategoryAxisEnd, boolean>;

// Whether each end of a tier's or a lane's slots makes room for what its
// sub-charts draw past it: a top or a right end that is not flush does, and
// every other end does not.
export type EndsMakingRoom = Record<CategoryAxisEnd, boolean>;

// The stroke reserves of a tier's or a lane's slots: the extents its category
// axis keeps for a grid line stroke before the first slot, between each pair
// and after the last.
export type StrokeReserves = { start: number; between: number; end: number };

// What a pane's category axis draws to mark its slots: whether it is a text
// or a period axis, where its ticks stand, at its slots' centres or at their
// sides, the grid line's width, whether the start of its first tier or lane
// and the end of its last are flush, and the end of each tier's or lane's
// slots that makes room where it is not flush, a vertical chart's right and a
// horizontal chart's top. A text axis's ticks stand where its tickPosition
// puts them, and a period axis's at its slots' sides.
export type CategoryAxisMarking = {
  axisType: "text" | "period";
  tickPosition: "center" | "sides";
  gridLineStrokeWidth: number;
  flush: FlushEnds;
  roomEnd: CategoryAxisEnd;
};

// A sub-chart's slots along its category axis: where the axis starts, the
// sub-chart's left edge on a vertical chart and its top edge on a horizontal
// one, its category clearance at that start and at its end, its slots' count
// and extent, where its ticks stand, and its stroke reserves.
export type SlotLayout = {
  axisStart: number;
  clearance: OverhangClearance;
  nSlots: number;
  slotExtent: number;
  tickPosition: CategoryAxisMarking["tickPosition"];
  strokeReserves: StrokeReserves;
};

export const NO_CATEGORY_CLEARANCE: OverhangClearance = { start: 0, end: 0 };

const NO_STROKE_RESERVES: StrokeReserves = { start: 0, between: 0, end: 0 };

// A text axis whose ticks stand at its slots' sides keeps a grid line stroke
// between each pair of slots and one at each end that is not flush. One whose
// ticks stand at its slots' centres keeps none, and neither does a period
// axis: it draws lines only at its year boundaries, and reserves there alone
// would make its periods unequal, so each line stands centred on its boundary,
// behind the marks.
export function strokeReservesOf(
  marking: Pick<
    CategoryAxisMarking,
    "axisType" | "tickPosition" | "gridLineStrokeWidth"
  >,
  flush: FlushEnds,
): StrokeReserves {
  if (marking.axisType === "period" || marking.tickPosition === "center") {
    return NO_STROKE_RESERVES;
  }
  const stroke = marking.gridLineStrokeWidth;
  return {
    start: flush.start ? 0 : stroke,
    between: stroke,
    end: flush.end ? 0 : stroke,
  };
}

// Only a pane's first tier or lane can start, and its last end, against an
// axis line.
export function tierOrLaneFlushEnds(
  flush: FlushEnds,
  ordinal: number,
  nTiersOrLanes: number,
): FlushEnds {
  return {
    start: flush.start && ordinal === 0,
    end: flush.end && ordinal === nTiersOrLanes - 1,
  };
}

// A place along the category axis, in slots from its start: slot k's centre
// stands at k + 0.5, and the line marking its leading edge at k, centred in
// the stroke reserve there, or on the boundary where none is kept. Between two
// centres a place moves at the slots' pitch, and between an end's line and
// the centre beside it in proportion, so a place moves with the slot extent
// at its own count of slots.
export function slotCoord(
  slots: Omit<SlotLayout, "tickPosition">,
  position: number,
): number {
  const { nSlots, slotExtent, strokeReserves: { start, between, end } } = slots;
  const pitch = slotExtent + between;
  const firstCentre = slots.axisStart + slots.clearance.start + start +
    slotExtent / 2;
  if (position < 0.5) {
    const startLine = firstCentre - slotExtent / 2 - start / 2;
    return startLine + 2 * position * (firstCentre - startLine);
  }
  const lastCentre = firstCentre + (nSlots - 1) * pitch;
  if (position > nSlots - 0.5) {
    const endLine = lastCentre + slotExtent / 2 + end / 2;
    return lastCentre + 2 * (position - nSlots + 0.5) * (endLine - lastCentre);
  }
  return firstCentre + (position - 0.5) * pitch;
}

// A line or a tick at a slot's centre is no wider than its slot.
export function centeredLineWidth(
  slots: Pick<SlotLayout, "slotExtent">,
  strokeWidth: number,
): { strokeWidth?: number } {
  return slots.slotExtent < strokeWidth
    ? { strokeWidth: slots.slotExtent }
    : {};
}

// The extent of a tier's or a lane's slots and their stroke reserves.
export function slotsAndReservesExtent(
  nSlots: number,
  slotExtent: number,
  strokeReserves: StrokeReserves,
): number {
  return nSlots * slotExtent + strokeReserves.start +
    Math.max(0, nSlots - 1) * strokeReserves.between + strokeReserves.end;
}

// A box's reach along the category axis about the place it stands on: the
// place `position` slots from the axis's start and `offset` slot extents on
// from there, as a bar stands off its slot's centre in its bar group, and the
// box reaching `startExtent` toward the axis's start and `endExtent` toward
// its end. A label that would stand past an end that makes no room moves off
// it, as `offEnd` says: one beside its mark along the axis takes the mark's
// other side, where its box reaches `offEnd`'s extents, and one centred on
// its mark slides along the axis until its box's edge stands at the
// sub-chart's edge there (`"slide"`). A mark has none: it is drawn past that
// end.
export type CategoryAxisReach = {
  position: number;
  offset: number;
  startExtent: number;
  endExtent: number;
  offEnd?: Pick<CategoryAxisReach, "startExtent" | "endExtent"> | "slide";
};

// A tier's or a lane's slots along the category axis: their count, their
// stroke reserves, the reaches of what the axis draws at each end that is not
// flush (its end line's grid line and tick, and the tick labels nearest that
// end), placed by layout alone, the reaches of the labels and marks its
// sub-charts draw, and the ends that make room for them.
export type CategoryAxisSlots = {
  nSlots: number;
  strokeReserves: StrokeReserves;
  axisReaches: CategoryAxisReach[];
  reaches: CategoryAxisReach[];
  makesRoom: EndsMakingRoom;
};

// A pane's category axis: the slots of its tiers or lanes along it, which
// share one slot extent, and whether it runs along the pane's width, as a
// vertical chart's does, or its height.
export type PaneCategoryAxisSlots = {
  tiersOrLanes: CategoryAxisSlots[];
  along: "width" | "height";
};

// A pane's tiers or lanes of `counts` slots, each with its stroke reserves,
// the reaches of its end lines and the ends that make room, before any label
// is measured. A line at an end that is not flush, its grid line and its
// tick as wide, reaches half that width from its centre; at a flush end the axis line
// standing there marks the end, and ticks and grid lines at the slots'
// centres stay within them.
export function tierOrLaneSlots(
  marking: CategoryAxisMarking,
  counts: number[],
): CategoryAxisSlots[] {
  const halfLine = marking.gridLineStrokeWidth / 2;
  return counts.map((nSlots, ordinal) => {
    const flush = tierOrLaneFlushEnds(marking.flush, ordinal, counts.length);
    const endLine = (end: CategoryAxisEnd): CategoryAxisReach[] =>
      marking.tickPosition === "center" || flush[end] ? [] : [{
        position: end === "start" ? 0 : nSlots,
        offset: 0,
        startExtent: end === "start" ? halfLine : 0,
        endExtent: end === "end" ? halfLine : 0,
      }];
    return {
      nSlots,
      strokeReserves: strokeReservesOf(marking, flush),
      axisReaches: [...endLine("start"), ...endLine("end")],
      reaches: [],
      makesRoom: {
        start: marking.roomEnd === "start" && !flush.start,
        end: marking.roomEnd === "end" && !flush.end,
      },
    };
  });
}

// A tick label centred on the place `position` slots from the axis's start,
// slot k's centre at k + 0.5, reaching `halfExtent` each way along the axis.
export type CenteredTickLabel = { position: number; halfExtent: number };

// The reaches of the tick labels at the ends of a tier's or a lane's slots,
// each toward its own end, at an end that is not flush: a flush end's corner
// holds its tick label.
export function endTickLabelReaches(
  flush: FlushEnds,
  first: CenteredTickLabel | undefined,
  last: CenteredTickLabel | undefined,
): CategoryAxisReach[] {
  return [
    ...(flush.start || first === undefined ? [] : [{
      position: first.position,
      offset: 0,
      startExtent: first.halfExtent,
      endExtent: 0,
    }]),
    ...(flush.end || last === undefined ? [] : [{
      position: last.position,
      offset: 0,
      startExtent: 0,
      endExtent: last.halfExtent,
    }]),
  ];
}

type ReachPastEnds = OverhangClearance & {
  startRate: number;
  endRate: number;
};

const NOTHING_PAST: ReachPastEnds = {
  start: 0,
  end: 0,
  startRate: 0,
  endRate: 0,
};

function furthestPast(a: ReachPastEnds, b: ReachPastEnds): ReachPastEnds {
  return {
    ...(b.start > a.start
      ? { start: b.start, startRate: b.startRate }
      : { start: a.start, startRate: a.startRate }),
    ...(b.end > a.end
      ? { end: b.end, endRate: b.endRate }
      : { end: a.end, endRate: a.endRate }),
  };
}

// How far a tier's or a lane's reaches stand past the start and the end of
// its slots at a slot extent, and how fast each falls as the slots widen, its
// box's place moving off that end at the rate its position and offset give.
// What the axis draws holds each end; what the sub-charts draw holds only an
// end that makes room. A mark past an end that makes no room is drawn there,
// and a label that would stand past it, past what the axis keeps there, moves
// off it, where an end that makes room holds it: its mirror about its place,
// or, slid to the sub-chart's edge, its whole box from that edge, which moves
// with what the axis keeps there and not with its slot.
function reachPastEnds(
  tierOrLane: CategoryAxisSlots,
  slotExtent: number,
): ReachPastEnds {
  const { nSlots, strokeReserves, makesRoom } = tierOrLane;
  const slots = {
    axisStart: 0,
    clearance: NO_CATEGORY_CLEARANCE,
    nSlots,
    slotExtent,
    strokeReserves,
  };
  const extent = slotsAndReservesExtent(nSlots, slotExtent, strokeReserves);
  const pastOf = (
    reach: Omit<CategoryAxisReach, "offEnd">,
  ): ReachPastEnds => {
    const place = slotCoord(slots, reach.position) + reach.offset * slotExtent;
    const rate = reach.position + reach.offset;
    return {
      start: reach.startExtent - place,
      end: place + reach.endExtent - extent,
      startRate: rate,
      endRate: nSlots - rate,
    };
  };
  const axis = tierOrLane.axisReaches.map(pastOf).reduce(
    furthestPast,
    NOTHING_PAST,
  );
  const movedOff = (
    reach: CategoryAxisReach,
    end: CategoryAxisEnd,
  ): ReachPastEnds => {
    if (reach.offEnd !== "slide") {
      return pastOf({ ...reach, ...reach.offEnd });
    }
    const pastOther = reach.startExtent + reach.endExtent - axis[end] - extent;
    const rateOther = nSlots -
      (end === "start" ? axis.startRate : axis.endRate);
    return end === "start"
      ? { start: 0, startRate: 0, end: pastOther, endRate: rateOther }
      : { start: pastOther, startRate: rateOther, end: 0, endRate: 0 };
  };
  const content = tierOrLane.reaches.map((reach): ReachPastEnds => {
    const past = pastOf(reach);
    const drawn = reach.offEnd === undefined
      ? past
      : !makesRoom.start && past.start > axis.start
      ? movedOff(reach, "start")
      : !makesRoom.end && past.end > axis.end
      ? movedOff(reach, "end")
      : past;
    return {
      ...drawn,
      start: makesRoom.start ? drawn.start : 0,
      end: makesRoom.end ? drawn.end : 0,
    };
  }).reduce(furthestPast, NOTHING_PAST);
  return furthestPast(axis, content);
}

// The clearance a tier or a lane keeps at each end of its slots at a slot
// extent: as far as the reaches that end holds stand past it.
export function categoryClearanceAt(
  tierOrLane: CategoryAxisSlots,
  slotExtent: number,
): OverhangClearance {
  const { start, end } = reachPastEnds(tierOrLane, slotExtent);
  return { start, end };
}

// The extent tiers or lanes take along their category axis at a slot extent:
// their slots, their stroke reserves and their category clearances.
export function categoryAxisExtentHolding(
  tiersOrLanes: CategoryAxisSlots[],
  slotExtent: number,
): number {
  return tiersOrLanes.reduce((sum, tierOrLane) => {
    const { start, end } = reachPastEnds(tierOrLane, slotExtent);
    return sum +
      slotsAndReservesExtent(
        tierOrLane.nSlots,
        slotExtent,
        tierOrLane.strokeReserves,
      ) +
      start + end;
  }, 0);
}

// The extent a pane's tiers or lanes of `counts` slots take along its
// category axis at a slot extent, placed by layout alone.
export function paneCategoryAxisExtent(
  marking: CategoryAxisMarking,
  counts: number[],
  slotExtent: number,
): number {
  return categoryAxisExtentHolding(
    tierOrLaneSlots(marking, counts),
    slotExtent,
  );
}

const MAX_NEWTON_STEPS = 64;
const SETTLED = 1e-9;

// The widest slot extent at which tiers or lanes that share it, each its
// slots, its stroke reserves and its own category clearance, take no more
// than `freeExtent` together. Each one's extent is convex in the slot extent
// between the slot extents at which a label moves off an end that makes no
// room, its slots growing with it and its clearance a largest of lines
// falling with it, and no lower below each, where the moved label reaches no
// less toward the end that holds it. So Newton's steps down from the widest
// slots, each along the lines its reaches at the ends lie on, never step past
// the widest that fit, and stop there. Where narrower slots would take no
// less, or no slots fit, the slots narrow no further.
export function slotExtentHolding(
  tiersOrLanes: CategoryAxisSlots[],
  freeExtent: number,
): number {
  const nSlots = tiersOrLanes.reduce((n, slots) => n + slots.nSlots, 0);
  const strokes = tiersOrLanes.reduce(
    (total, slots) =>
      total + slotsAndReservesExtent(slots.nSlots, 0, slots.strokeReserves),
    0,
  );
  const step = (slotExtent: number, round: number): number => {
    const { clearances, rates } = tiersOrLanes.reduce(
      (sum, tierOrLane) => {
        const past = reachPastEnds(tierOrLane, slotExtent);
        return {
          clearances: sum.clearances + past.start + past.end,
          rates: sum.rates + (past.start > 0 ? past.startRate : 0) +
            (past.end > 0 ? past.endRate : 0),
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

// The category clearance of each of the tiers or lanes that take
// `freeExtent` together: the least that holds inside its sub-chart every
// reach its ends hold, at the widest slots that leave room for them. Where
// no slots leave room for them, the clearances take the room the narrowest
// slots leave, in proportion at each end.
export function measureCategoryClearance(
  tiersOrLanes: CategoryAxisSlots[],
  freeExtent: number,
): OverhangClearance[] {
  const slotExtent = slotExtentHolding(tiersOrLanes, freeExtent);
  const clearances = tiersOrLanes.map((tierOrLane) =>
    categoryClearanceAt(tierOrLane, slotExtent)
  );
  const room = Math.max(
    0,
    freeExtent - tiersOrLanes.reduce(
      (total, slots) =>
        total +
        slotsAndReservesExtent(slots.nSlots, slotExtent, slots.strokeReserves),
      0,
    ),
  );
  const total = clearances.reduce((sum, c) => sum + c.start + c.end, 0);
  return total <= room ? clearances : clearances.map((c) => ({
    start: room * c.start / total,
    end: room * c.end / total,
  }));
}

// Tiers or lanes laid out along their category axis in `freeExtent`: the one
// slot extent they share, the one given or else the widest their clearances
// leave, and each one's extent, its slots, its stroke reserves and its
// clearance.
export function layOutTiersOrLanes(
  tiersOrLanes: CategoryAxisSlots[],
  clearances: OverhangClearance[],
  freeExtent: number,
  slotExtent: number | undefined,
): { slotExtent: number; extents: number[] } {
  const extentAt = (shared: number) =>
    tiersOrLanes.map((tierOrLane, i) =>
      slotsAndReservesExtent(
        tierOrLane.nSlots,
        shared,
        tierOrLane.strokeReserves,
      ) +
      clearances[i].start + clearances[i].end
    );
  const nSlots = tiersOrLanes.reduce((n, slots) => n + slots.nSlots, 0);
  const fixed = extentAt(0).reduce((a, b) => a + b, 0);
  const shared = slotExtent ??
    Math.max(0, (freeExtent - fixed) / Math.max(1, nSlots));
  return { slotExtent: shared, extents: extentAt(shared) };
}
