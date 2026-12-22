// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// Small helpers that localise orientation-dependent geometry to one place.
// Content primitive generators should express their math in logical
// (category-axis, value-axis) terms and use these helpers to project to
// screen coordinates.

import type {
  ChartErrorBarPrimitive,
  ChartValueInfo,
  ColorKeyOrString,
  DataLabel,
  PrimitiveItem,
} from "../deps.ts";
import {
  Coordinates,
  hitIdentity,
  isOverflow,
  RectCoordsDims,
  withPaintedBounds,
} from "../deps.ts";
import type { CategoryAxisEnd } from "../_axes/slot_layout.ts";
import {
  categoryAxisReachOfBox,
  dataLabelBox,
  ORIGIN,
  type ResolvedDataLabel,
  valueAxisReachOfBox,
} from "./content_generation_types.ts";

export type Orientation = "vertical" | "horizontal";

export type ValueAxisSide = "start" | "end";

// Extract the value-axis coordinate from a mapped Coordinates object.
// Vertical: value lives on Y. Horizontal: value lives on X.
export function valueCoord(c: Coordinates, orientation: Orientation): number {
  return orientation === "horizontal" ? c.x() : c.y();
}

// Extract the category-axis coordinate from a mapped Coordinates object.
// (Inverse of valueCoord.)
export function catCoord(c: Coordinates, orientation: Orientation): number {
  return orientation === "horizontal" ? c.y() : c.x();
}

// Direction a positive value extends from the zero line.
// Vertical: Y decreases as value increases (bar grows upward) → -1.
// Horizontal: X increases as value increases (bar grows rightward) → +1.
export function valueExtendDir(orientation: Orientation): 1 | -1 {
  return orientation === "horizontal" ? 1 : -1;
}

export function withValueCoord(
  c: Coordinates,
  value: number,
  orientation: Orientation,
): Coordinates {
  return orientation === "horizontal"
    ? new Coordinates([value, c.y()])
    : new Coordinates([c.x(), value]);
}

export function withValueExtentOf(
  rect: RectCoordsDims,
  from: RectCoordsDims,
  orientation: Orientation,
): RectCoordsDims {
  return orientation === "horizontal"
    ? new RectCoordsDims({ x: from.x(), y: rect.y(), w: from.w(), h: rect.h() })
    : new RectCoordsDims({
      x: rect.x(),
      y: from.y(),
      w: rect.w(),
      h: from.h(),
    });
}

// Extent of a rect along the category axis.
// Vertical: width (bars stand side-by-side horizontally).
// Horizontal: height (bars stack vertically).
export function catExtentOfRect(
  rect: RectCoordsDims,
  orientation: Orientation,
): number {
  return orientation === "horizontal" ? rect.h() : rect.w();
}

export function valueAxisExtentOfRect(
  rect: RectCoordsDims,
  orientation: Orientation,
): number {
  return orientation === "horizontal" ? rect.w() : rect.h();
}

// A rect grown past its edge on the value axis's start side: its left in
// horizontal, its bottom in vertical.
export function growOnValueAxisStartSide(
  rect: RectCoordsDims,
  by: number,
  orientation: Orientation,
): RectCoordsDims {
  return orientation === "horizontal"
    ? new RectCoordsDims({
      x: rect.x() - by,
      y: rect.y(),
      w: rect.w() + by,
      h: rect.h(),
    })
    : new RectCoordsDims({
      x: rect.x(),
      y: rect.y(),
      w: rect.w(),
      h: rect.h() + by,
    });
}

// A rect grown past its edges along the category axis: its left and its right
// in vertical, its top and its bottom in horizontal, the category axis's
// start and its end.
export function growAtCategoryAxisEnds(
  rect: RectCoordsDims,
  by: Record<CategoryAxisEnd, number>,
  orientation: Orientation,
): RectCoordsDims {
  return orientation === "horizontal"
    ? new RectCoordsDims({
      x: rect.x(),
      y: rect.y() - by.start,
      w: rect.w(),
      h: rect.h() + by.start + by.end,
    })
    : new RectCoordsDims({
      x: rect.x() - by.start,
      y: rect.y(),
      w: rect.w() + by.start + by.end,
      h: rect.h(),
    });
}

// A label moved off an end of the category axis that makes no room, `end`,
// slides along that axis until its box's edge stands at the sub-chart's edge
// there, keeping its place across the axis. A label not moved stands as it
// is placed.
export function slideOffCategoryAxisEnd(
  label: DataLabel,
  end: CategoryAxisEnd | undefined,
  subChartRcd: RectCoordsDims,
  orientation: Orientation,
): DataLabel {
  if (end === undefined) {
    return label;
  }
  const box = dataLabelBox(label, label);
  const position = orientation === "horizontal"
    ? new Coordinates([
      label.position.x(),
      label.position.y() +
      (end === "start"
        ? subChartRcd.y() - box.y()
        : subChartRcd.bottomY() - box.bottomY()),
    ])
    : new Coordinates([
      label.position.x() +
      (end === "start"
        ? subChartRcd.x() - box.x()
        : subChartRcd.rightX() - box.rightX()),
      label.position.y(),
    ]);
  return { ...label, position };
}

// Center of a rect along the category axis.
export function catCenterOfRect(
  rect: RectCoordsDims,
  orientation: Orientation,
): number {
  return orientation === "horizontal" ? rect.centerY() : rect.centerX();
}

export function sideEdgeCenterOfRect(
  rect: RectCoordsDims,
  side: ValueAxisSide,
  orientation: Orientation,
): Coordinates {
  return orientation === "horizontal"
    ? new Coordinates([
      side === "end" ? rect.rightX() : rect.x(),
      rect.centerY(),
    ])
    : new Coordinates([
      rect.centerX(),
      side === "end" ? rect.y() : rect.bottomY(),
    ]);
}

// Build a bar rectangle from logical extents.
// - catStart / catExtent: position/extent along the category axis (series slot).
// - valueStart / valueEnd: two points on the value axis; the bar spans between
//   them whichever lies toward the end side (a bar drawn toward the start
//   side, or a diff bar whose value is below the previous series').
export function makeBarRect(
  p: {
    catStart: number;
    catExtent: number;
    valueStart: number;
    valueEnd: number;
  },
  orientation: Orientation,
): RectCoordsDims {
  const valueMin = Math.min(p.valueStart, p.valueEnd);
  const valueSpan = Math.abs(p.valueEnd - p.valueStart);
  if (orientation === "horizontal") {
    return new RectCoordsDims({
      x: valueMin,
      y: p.catStart,
      w: valueSpan,
      h: p.catExtent,
    });
  }
  return new RectCoordsDims({
    x: p.catStart,
    y: valueMin,
    w: p.catExtent,
    h: valueSpan,
  });
}

// Emit a chart-error-bar primitive. Given logical (categoryCenter, valueUb,
// valueLb, capExtent) the helper routes to the correct orientation variant of
// the discriminated union.
export function makeErrorBarPrimitive(params: {
  key: string;
  item: PrimitiveItem | undefined;
  meta: { value: ChartValueInfo };
  categoryCenter: number;
  valueUb: number;
  valueLb: number;
  capExtent: number;
  strokeColor: ColorKeyOrString;
  strokeWidth: number;
  zIndex: number;
  orientation: Orientation;
  plotAreaRcd: RectCoordsDims;
}): ChartErrorBarPrimitive {
  const valueMin = Math.min(params.valueUb, params.valueLb);
  const valueSpan = Math.abs(params.valueUb - params.valueLb);
  const hitBounds = params.orientation === "horizontal"
    ? new RectCoordsDims({
      x: valueMin,
      y: params.categoryCenter - params.capExtent / 2,
      w: valueSpan,
      h: params.capExtent,
    })
    : new RectCoordsDims({
      x: params.categoryCenter - params.capExtent / 2,
      y: valueMin,
      w: params.capExtent,
      h: valueSpan,
    });
  const common = {
    type: "chart-error-bar" as const,
    key: params.key,
    ...hitIdentity(params.item, "marker", hitBounds),
    plotAreaRcd: params.plotAreaRcd,
    zIndex: params.zIndex,
    meta: params.meta,
    strokeColor: params.strokeColor,
    strokeWidth: params.strokeWidth,
    capWidth: params.capExtent,
  };
  if (params.orientation === "horizontal") {
    return withPaintedBounds({
      ...common,
      orientation: "horizontal" as const,
      centerY: params.categoryCenter,
      ubX: params.valueUb,
      lbX: params.valueLb,
    });
  }
  return withPaintedBounds({
    ...common,
    orientation: "vertical" as const,
    centerX: params.categoryCenter,
    ubY: params.valueUb,
    lbY: params.valueLb,
  });
}

// A centre label is drawn only where its bar holds its need.
export function makeBarCenterDataLabel(
  label: ResolvedDataLabel,
  barRcd: RectCoordsDims,
  orientation: Orientation,
): DataLabel | undefined {
  return insideBar(
    insideBarLabelNeed(label, "center", orientation),
    {
      mText: label.mText,
      position: barRcd.centerCoords(),
      alignH: "center",
      alignV: "middle",
      halo: label.halo,
    },
    barRcd,
    orientation,
  );
}

// An inside-end label stands inside its bar at the value end on `side`, its
// box its offset clear of that edge, as the fit asks, so a halo stands
// inside the bar too, and is drawn only where its bar holds its need.
export function makeBarInsideEndDataLabel(
  label: ResolvedDataLabel,
  barRcd: RectCoordsDims,
  side: ValueAxisSide,
  orientation: Orientation,
): DataLabel | undefined {
  const edge = sideEdgeCenterOfRect(barRcd, side, orientation);
  const inward = side === "end" ? "start" : "end";
  const atEdge = valueAxisReachOfBox(
    dataLabelBox(
      label,
      makeValueEndDataLabel({ ...label, offset: 0 }, edge, inward, orientation),
    ),
    edge,
    orientation,
  );
  const haloPastText = side === "end" ? atEdge.endExtent : atEdge.startExtent;
  return insideBar(
    insideBarLabelNeed(label, "inside-end", orientation),
    makeValueEndDataLabel(
      { ...label, offset: label.offset + haloPastText },
      edge,
      inward,
      orientation,
    ),
    barRcd,
    orientation,
  );
}

// What a label inside its bar needs of it, as the draw places it at
// `position`. Its text is centred across the bar, so its halo's wider side
// reaches out on both sides: across, twice its box's farther reach along the
// category axis, which the bar's thickness holds. Along the value axis its
// offset stands clear of each end of the bar, where the next segment of a
// stack or the bar's own end begins, and the bar's length holds: a centre
// label's text centred there too, twice its farther reach; an inside-end
// label's box, its offset clear of its value end, its box's extent.
export function insideBarLabelNeed(
  label: Pick<ResolvedDataLabel, "mText" | "halo" | "offset">,
  position: "center" | "inside-end",
  orientation: Orientation,
): { across: number; along: number } {
  const box = dataLabelBox(label, {
    position: ORIGIN,
    alignH: "center",
    alignV: "middle",
  });
  const across = categoryAxisReachOfBox(box, ORIGIN, orientation);
  const along = valueAxisReachOfBox(box, ORIGIN, orientation);
  return {
    across: 2 * Math.max(across.startExtent, across.endExtent),
    along: position === "center"
      ? 2 * (Math.max(along.startExtent, along.endExtent) + label.offset)
      : valueAxisExtentOfRect(box, orientation) + 2 * label.offset,
  };
}

// A label inside its bar fits where its bar's thickness and length each hold
// its need, compared through isOverflow, since a bar sized to be as thick as
// its label is laid out again in the draw a few units in the last place
// thinner.
function insideBar(
  need: { across: number; along: number },
  placed: DataLabel,
  barRcd: RectCoordsDims,
  orientation: Orientation,
): DataLabel | undefined {
  return isOverflow(need.across, catExtentOfRect(barRcd, orientation)) ||
      isOverflow(need.along, valueAxisExtentOfRect(barRcd, orientation))
    ? undefined
    : placed;
}

// `anchor` is the mark's value end: the middle of a bar's edge at its value
// end, or a line's point. The label stands past it on `side`.
export function makeValueEndDataLabel(
  label: Pick<ResolvedDataLabel, "mText" | "halo" | "offset">,
  anchor: Coordinates,
  side: ValueAxisSide,
  orientation: Orientation,
): DataLabel {
  const offset = valueExtendDir(orientation) *
    (side === "end" ? label.offset : -label.offset);
  return orientation === "horizontal"
    ? {
      mText: label.mText,
      position: new Coordinates([anchor.x() + offset, anchor.y()]),
      alignH: side === "end" ? "left" : "right",
      alignV: "middle",
      halo: label.halo,
    }
    : {
      mText: label.mText,
      position: new Coordinates([anchor.x(), anchor.y() + offset]),
      alignH: "center",
      alignV: side === "end" ? "bottom" : "top",
      halo: label.halo,
    };
}
