// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isNear } from "../_axes/near_value.ts";
import type { OverhangClearance, ValueRange } from "../types.ts";
import type {
  AnchoredValueAxisReach,
  ResolvedReferenceLine,
  SubChartContent,
  ValueAxisReach,
} from "./content_generation_types.ts";

type ReachAtFraction = ValueAxisReach & { fraction: number };

// A part's reach at its anchor's fraction of its value axis's range, and a
// label's where it would stand past the start and moves off it.
export type ValueAxisReachAtFraction = ReachAtFraction & {
  offStart?: ReachAtFraction;
};

// What a value axis's clearance is solved over: the clearance each end starts
// from, what the axis draws there placed by layout alone, and the reaches of
// the parts drawn at its ends.
export type ValueClearanceParts = {
  from: OverhangClearance;
  reaches: ValueAxisReachAtFraction[];
};

const EXTENT_HALVINGS = 60;
const MAX_EXTENT_DOUBLINGS = 64;

// A part at fraction f of the range, reaching r toward the end side, stays
// inside an extent W when ce + (W - cs - ce)(1 - f) >= r. The start makes no
// room, so it stays where it starts: a part reaching past it is drawn past
// it, and a label that would stand past it moves off it, where its reach is
// `offStart`, which the end then holds. The end rises from where it starts
// as far as the parts need, or, where no end holds them, stops at the
// extent, which the caller's clamp then bounds. A part off the range is
// drawn off the sub-chart and holds no end.
export function measureValueClearance(
  extent: number,
  parts: ValueClearanceParts,
): OverhangClearance {
  return settleValueClearance(extent, parts, extent);
}

// The least extent at which the clearance holds every part within
// `maxFractionOfExtent` of the extent at each end, so its clamp cuts
// nothing: the turns, each end capped there, settle below the cap. The
// clearance shrinks as the extent grows and the cap grows with it, so the
// extents that hold it are all those past one. A clamp that allows no
// clearance is held by no extent, and none is asked for.
export function minValueClearanceExtent(
  parts: ValueClearanceParts,
  maxFractionOfExtent: number,
): number {
  const { from, reaches } = parts;
  const needsNone = from.start <= 0 && from.end <= 0 &&
    reaches.every((r) => r.endExtent <= 0 && (r.offStart?.endExtent ?? 0) <= 0);
  if (maxFractionOfExtent <= 0 || needsNone) {
    return 0;
  }
  const holds = (extent: number) => {
    const cap = extent * maxFractionOfExtent;
    const { start, end } = settleValueClearance(extent, parts, cap);
    return start < cap && end < cap;
  };
  let short = 0;
  let held = 1;
  for (let doubling = 0; !holds(held); doubling++) {
    if (doubling === MAX_EXTENT_DOUBLINGS) {
      throw new Error("No extent holds a value axis's clearance");
    }
    short = held;
    held *= 2;
  }
  for (let halving = 0; halving < EXTENT_HALVINGS; halving++) {
    const mid = (short + held) / 2;
    if (holds(mid)) {
      held = mid;
    } else {
      short = mid;
    }
  }
  return held;
}

// How far a part on the range reaches past the start of an extent under a
// clearance: 0 for one that stays inside it or lies off the range.
export function reachPastStart(
  reach: ReachAtFraction,
  extent: number,
  clearance: OverhangClearance,
): number {
  return isOnRange(reach)
    ? Math.max(
      0,
      reach.startExtent -
        (clearance.start +
          (extent - clearance.start - clearance.end) * reach.fraction),
    )
    : 0;
}

// Every part a category-and-value sub-chart's values draw at its value axis:
// each value's data label, its point's marker, its line's stroke and its
// error bar's caps, and each cascade arrow's label, read on the range of the
// axis it is drawn against.
export function valueReaches(
  content: Pick<SubChartContent, "resolvedValues" | "resolvedCascadeArrows">,
): ValueAxisReachAtFraction[] {
  return [
    ...content.resolvedValues.flat().flatMap((resolvedValue) =>
      resolvedValue === undefined ? [] : [
        ...(resolvedValue.label === undefined ? [] : [resolvedValue.label]),
        ...(resolvedValue.markerReach === undefined
          ? []
          : [resolvedValue.markerReach]),
        ...resolvedValue.strokeReaches,
      ].flatMap((reach) => reachAtFraction(reach, resolvedValue.info))
    ),
    ...content.resolvedCascadeArrows.flatMap((arrow) =>
      arrow.label === undefined ? [] : reachAtFraction(arrow.label, arrow.from)
    ),
  ];
}

// Each reference line's stroke and its label.
export function referenceLineReaches(
  lines: ResolvedReferenceLine[],
): ValueAxisReachAtFraction[] {
  return lines.flatMap((line) =>
    [line.strokeReach, line.label].flatMap((reach) =>
      reach === undefined ? [] : reachAtFraction(reach, line.info)
    )
  );
}

export function reachAtFraction(
  reach: AnchoredValueAxisReach & { offStart?: AnchoredValueAxisReach },
  range: ValueRange,
): ValueAxisReachAtFraction[] {
  const at = (anchored: AnchoredValueAxisReach): ReachAtFraction[] => {
    const fraction = fractionOfRange(anchored.anchorValue, range);
    return fraction === undefined ? [] : [{
      startExtent: anchored.startExtent,
      endExtent: anchored.endExtent,
      fraction,
    }];
  };
  const [offStart] = reach.offStart === undefined ? [] : at(reach.offStart);
  return at(reach).map((atFraction) =>
    offStart === undefined ? atFraction : { ...atFraction, offStart }
  );
}

// An anchor near an end of the range stands at it: the ticks leave a bound
// that noise carried past their end there, and its part is drawn at the end.
function fractionOfRange(
  value: number,
  range: ValueRange,
): number | undefined {
  const { valueMin, valueMax } = range;
  if (valueMax - valueMin <= 0) {
    return undefined;
  }
  return isNear(value, valueMin, range)
    ? 0
    : isNear(value, valueMax, range)
    ? 1
    : (value - valueMin) / (valueMax - valueMin);
}

function isOnRange(reach: ReachAtFraction): boolean {
  return reach.fraction >= 0 && reach.fraction <= 1;
}

// The least end at which every part on the range stays inside the extent's
// end side, with the start held.
function endFor(
  extent: number,
  start: number,
  from: number,
  reaches: ReachAtFraction[],
): number {
  return reaches.filter(isOnRange).reduce(
    (end, r) =>
      r.fraction <= 0 ? end : Math.max(
        end,
        (r.endExtent - (extent - start) * (1 - r.fraction)) / r.fraction,
      ),
    from,
  );
}

// Each end rises no further than `cap`. A label that stands past the start at
// the end the other parts leave moves off it, which needs no less of the end
// than it did, so the end only rises and more labels may stand past the
// start: each round moves one or more, and the turns stop where none moves. A
// label stands past the start at every end above one it stood past it at, so
// `reachPastStart` at the clearance returned names exactly the labels moved.
function settleValueClearance(
  extent: number,
  { from, reaches }: ValueClearanceParts,
  cap: number,
): OverhangClearance {
  const start = Math.min(cap, from.start);
  const moved = new Set<ValueAxisReachAtFraction>();
  for (;;) {
    const end = Math.min(
      cap,
      endFor(
        extent,
        start,
        from.end,
        reaches.map((r) => moved.has(r) ? r.offStart ?? r : r),
      ),
    );
    const moving = reaches.filter((r) =>
      r.offStart !== undefined && !moved.has(r) &&
      reachPastStart(r, extent, { start, end }) > 0
    );
    if (moving.length === 0) {
      return { start, end };
    }
    moving.forEach((r) => moved.add(r));
  }
}
