// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  affineRect,
  arrowheadCoords,
  composeAffines,
  computeItemKey,
  distanceToPolyline,
  flattenPathSegments,
  IDENTITY_AFFINE,
  intersectRcd,
  labelBoxRcd,
  pointInPolygonEvenOdd,
  RectCoordsDims,
  unapplyAffine,
} from "./deps.ts";
import type {
  Affine,
  AlignH,
  AlignV,
  Arrowhead,
  Coordinates,
  HitIdentity,
  Hittable,
  LabelHalo,
  LayoutGapColDivider,
  MeasuredText,
  PieSlicePrimitive,
  PointStyle,
  Primitive,
  PrimitiveItem,
  PrimitivePart,
  Pt,
} from "./deps.ts";
import { drawsOutline } from "./measure_elements.ts";
import { elementsInPaintOrder } from "./sub_scenes.ts";
import { isSubScene } from "./types.ts";
import type { Scene, SubScene } from "./types.ts";

// What a person selects and edits in a scene, by identity alone, so it stands
// for the same thing in every measure of it.
export type ItemTarget = { item: PrimitiveItem; part: PrimitivePart };

// What a point can hit, its hit rect placed: in the DU of the scene the index
// was built from. A divider is as the scene that holds it has it.
export type HitTarget =
  | ({ kind: "item"; hitBounds: RectCoordsDims } & ItemTarget)
  | {
    kind: "divider";
    divider: LayoutGapColDivider;
    hitBounds: RectCoordsDims;
  };

// What a point hits, and what it hits inside that, where something is.
export type Hit = HitTarget & { inner?: Hit };

// Built once for each measured scene. Only buildHitIndex makes one, since the
// key of what it keeps beside the scene is private to this file.
export type HitIndex = {
  readonly scene: Scene;
  readonly [CANDIDATES]: readonly Candidate[];
};

export function buildHitIndex(scene: Scene): HitIndex {
  return { scene, [CANDIDATES]: candidatesOf(scene, IDENTITY_AFFINE) };
}

// The topmost target the point, in the DU of the index's scene, lies on.
// cssPxPerDu is how many CSS px one DU of that scene spans where it is shown.
export function hitTest(
  index: HitIndex,
  point: Pt,
  cssPxPerDu = 1,
): Hit | undefined {
  return topmostHit(index[CANDIDATES], point, REACH_CSS_PX / cssPxPerDu);
}

// The top-level targets, topmost first.
export function getHitTargets(index: HitIndex): HitTarget[] {
  return index[CANDIDATES].map(({ target }) => target);
}

// The topmost top-level target of that identity.
export function getHitTarget(
  index: HitIndex,
  item: PrimitiveItem,
  part: PrimitivePart,
): HitTarget | undefined {
  return getHitTargets(index).find((target) =>
    target.kind === "item" && isSameItemTarget(target, { item, part })
  );
}

export function isSameItemTarget(a: ItemTarget, b: ItemTarget): boolean {
  return a.part === b.part && computeItemKey(a.item) === computeItemKey(b.item);
}

const CANDIDATES: unique symbol = Symbol("candidates");

// How far past what it paints a stroke or a point is hit, for the pointer: a
// line one pixel wide could not otherwise be clicked.
const REACH_CSS_PX = 4;

// How far to either side of its line a divider is hit. It is a length in DU at
// every size, since a divider's hit rect holds it and getHitTargets lists hit
// rects with no scale.
const DIVIDER_REACH_DU = 15;

const TWO_PI = 2 * Math.PI;

type Candidate = {
  target: HitTarget;
  shape: HitShape;
  // Maps the DU of the scene that holds it into the root's.
  affine: Affine;
  // The frame of the clipped sub-scene that holds it, placed.
  clip?: RectCoordsDims;
  // What is tried inside it, topmost first.
  inner: readonly Candidate[];
};

// Where in its hit rect a candidate is hit. The point and the lengths are in
// the DU of the scene that holds it.
type HitShape = {
  // How far past its hit rect it paints, for what is hit within the reach of
  // what it paints. A shape without it is never hit past its hit rect.
  paintsPast?: number;
  holds: (point: Pt, reach: number) => boolean;
};

type HittablePrimitive = Extract<Primitive, Hittable<PrimitivePart>>;

const WHOLE_HIT_RECT: HitShape = { holds: () => true };

// Topmost first, the reverse of the order the scene is painted in. A
// sub-scene that stands for nothing is no candidate, so what it holds is tried
// in its place. An element at opacity 0 is not drawn, so it is not hit, nor is
// one whose hit rect has no area, which draws nothing. The scene's dividers
// come after all its elements, in the order it lists them, since nothing paints
// one.
function candidatesOf(
  scene: Scene,
  affine: Affine,
  clip?: RectCoordsDims,
): Candidate[] {
  // `target` is as the scene has it, its hit rect not placed.
  const candidate = (
    target: HitTarget,
    shape: HitShape,
    inner: Candidate[],
  ): Candidate[] =>
    target.hitBounds.w() > 0 && target.hitBounds.h() > 0
      ? [{
        target: { ...target, hitBounds: affineRect(affine, target.hitBounds) },
        shape,
        affine,
        clip,
        inner,
      }]
      : [];
  const itemCandidate = (
    { item, part, hitBounds }: Hittable<PrimitivePart>,
    shape: HitShape,
    inner: Candidate[],
  ): Candidate[] =>
    candidate({ kind: "item", item, part, hitBounds }, shape, inner);
  const elements = elementsInPaintOrder(scene).toReversed().flatMap((el) => {
    if (el.opacity === 0) {
      return [];
    }
    if (isSubScene(el)) {
      const inside = candidatesInside(el, affine, clip);
      return el.part === undefined
        ? inside
        : itemCandidate(el, WHOLE_HIT_RECT, inside);
    }
    const entries = nestedEntries(el).toReversed().flatMap((entry) =>
      entry.part === undefined ? [] : itemCandidate(entry, WHOLE_HIT_RECT, [])
    );
    return el.part === undefined
      ? entries
      : itemCandidate(el, hitShape(el), entries);
  });
  const dividers = (scene.dividers ?? []).flatMap((divider) =>
    candidate(
      { kind: "divider", divider, hitBounds: dividerHitRcd(divider) },
      WHOLE_HIT_RECT,
      [],
    )
  );
  return [...elements, ...dividers];
}

function dividerHitRcd({ line }: LayoutGapColDivider): RectCoordsDims {
  return new RectCoordsDims({
    x: line.x - DIVIDER_REACH_DU,
    y: line.y1,
    w: 2 * DIVIDER_REACH_DU,
    h: line.y2 - line.y1,
  });
}

function candidatesInside(
  { scene, affine: own, clip: isClipped }: SubScene,
  affine: Affine,
  clip: RectCoordsDims | undefined,
): Candidate[] {
  const placed = composeAffines(affine, own);
  if (isClipped === undefined) {
    return candidatesOf(scene, placed, clip);
  }
  const frame = affineRect(placed, new RectCoordsDims(scene.frame));
  return candidatesOf(
    scene,
    placed,
    clip === undefined ? frame : intersectRcd(frame, clip),
  );
}

// The data of a primitive that stands for its own thing, in paint order.
function nestedEntries(p: Primitive): HitIdentity<PrimitivePart>[] {
  switch (p.type) {
    case "chart-axis":
      return p.ticks;
    case "figure-legend":
      return p.entries;
    case "markdown-block":
      return p.texts.flatMap((text) => text.lines.flatMap((line) => line.runs));
    default:
      return [];
  }
}

// `reach` is in the DU of the root.
function topmostHit(
  candidates: readonly Candidate[],
  point: Pt,
  reach: number,
): Hit | undefined {
  const hit = candidates.find((candidate) => isHit(candidate, point, reach));
  if (hit === undefined) {
    return undefined;
  }
  const inner = topmostHit(hit.inner, point, reach);
  return inner === undefined ? hit.target : { ...hit.target, inner };
}

function isHit(
  { target: { hitBounds }, shape, affine, clip }: Candidate,
  point: Pt,
  reach: number,
): boolean {
  const past = shape.paintsPast === undefined
    ? 0
    : shape.paintsPast * affine.sf + reach;
  return holdsWithin(hitBounds, point, past) &&
    (clip === undefined || holdsWithin(clip, point, 0)) &&
    shape.holds(unapplyAffine(affine, point), reach / affine.sf);
}

function holdsWithin(rcd: RectCoordsDims, { x, y }: Pt, past: number): boolean {
  return x >= rcd.x() - past && x <= rcd.rightX() + past &&
    y >= rcd.y() - past && y <= rcd.bottomY() + past;
}

// A shape works its geometry out for the first point within its hit rect and
// keeps it, so an index of many paths costs no more to build than one of rects,
// and a pointer that moves over one path flattens it once.
function hitShape(p: HittablePrimitive): HitShape {
  switch (p.type) {
    case "chart-bar":
    case "chart-error-bar":
    case "chart-header":
    case "chart-sub-chart-text":
    case "figure-text":
    case "figure-label":
    case "table-cell":
    case "table-row-header":
    case "table-col-header":
    case "markdown-block":
    case "page-text":
    case "diagram-box":
    case "diagram-text":
    case "sankey-node":
      return WHOLE_HIT_RECT;
    case "chart-data-point":
    case "scatter-point":
      return pointShape(p.coords, p.style);
    case "chart-line-series":
      return strokeShape(p.style.strokeWidth, () => [toPts(p.coords)]);
    case "chart-connector":
      return strokeShape(
        p.style.strokeWidth,
        () => [toPts(p.coords), ...arrowheadPolylines(p.arrowheads)],
      );
    case "chart-reference-line":
      return strokeShape(
        p.style.strokeWidth,
        () => [toPts(p.coords)],
        p.label && labelBox(p.label),
      );
    case "chart-cascade-arrow":
      return strokeShape(
        p.pathStyle.stroke?.width ?? 0,
        () => [
          ...flattenPathSegments(p.pathSegments),
          ...arrowheadPolylines({ end: p.arrowhead }),
        ],
      );
    case "diagram-connector":
      return strokeShape(
        p.style.strokeWidth,
        () => [
          ...flattenPathSegments(p.pathSegments),
          ...arrowheadPolylines(p.arrowheads),
        ],
        p.label?.rcd,
      );
    case "diagram-region": {
      const label = p.label && labelBox(p.label);
      if (p.shape === "bracket") {
        return strokeShape(
          p.style.strokeWidth,
          () => (p.paths ?? []).flatMap(flattenPathSegments),
          label,
        );
      }
      const { rect, outline } = p;
      return outline !== undefined && drawsOutline(p)
        ? polygonShape(() => outline.map((ring) => ring.points), label)
        : { holds: (point) => holdsAny([rect, label], point) };
    }
    case "chart-area-series":
    case "chart-error-band":
      return polygonShape(() => [toPts(p.coords)]);
    case "map-area":
    case "sankey-link":
      return polygonShape(() => flattenPathSegments(p.pathSegments));
    case "pie-slice":
      return { holds: (point) => isInSlice(p, point) };
  }
}

function pointShape(coords: Coordinates, style: PointStyle): HitShape {
  const paintsPast = style.strokeWidth / 2;
  return {
    paintsPast,
    holds: ({ x, y }, reach) =>
      Math.hypot(x - coords.x(), y - coords.y()) <=
        style.radius + paintsPast + reach,
  };
}

// A stroke, and the box of its label, which has no reach. Its hit rect holds
// all it paints.
function strokeShape(
  strokeWidth: number,
  workOutPolylines: () => Pt[][],
  label?: RectCoordsDims,
): HitShape {
  const polylines = once(workOutPolylines);
  return {
    paintsPast: 0,
    holds: (point, reach) =>
      holdsAny([label], point) ||
      polylines().some((points) =>
        distanceToPolyline(point, points) <= strokeWidth / 2 + reach
      ),
  };
}

function polygonShape(
  workOutRings: () => Pt[][],
  label?: RectCoordsDims,
): HitShape {
  const rings = once(workOutRings);
  return {
    holds: (point) =>
      holdsAny([label], point) || pointInPolygonEvenOdd(point, rings()),
  };
}

function once<T extends object>(workOut: () => T): () => T {
  let kept: T | undefined;
  return () => kept ??= workOut();
}

// Its sector, the gap between it and its neighbours shared with them.
function isInSlice(
  { cx, cy, innerR, outerR, startAngle, endAngle }: PieSlicePrimitive,
  { x, y }: Pt,
): boolean {
  const radius = Math.hypot(x - cx, y - cy);
  const turn = (Math.atan2(y - cy, x - cx) - startAngle) % TWO_PI;
  return radius >= innerR && radius <= outerR &&
    (turn < 0 ? turn + TWO_PI : turn) <= endAngle - startAngle;
}

function holdsAny(
  rcds: (RectCoordsDims | undefined)[],
  { x, y }: Pt,
): boolean {
  return rcds.some((rcd) => rcd?.contains(x, y));
}

function labelBox(
  { mText, position, alignH, alignV, halo }: {
    mText: MeasuredText;
    position: Coordinates;
    alignH: AlignH;
    alignV: AlignV;
    halo?: LabelHalo;
  },
): RectCoordsDims {
  return labelBoxRcd(mText, position, alignH, alignV, halo?.padding);
}

function arrowheadPolylines(
  heads: { start?: Arrowhead; end?: Arrowhead } | undefined,
): Pt[][] {
  return [heads?.start, heads?.end].flatMap((head) =>
    head === undefined ? [] : [toPts(arrowheadCoords(head))]
  );
}

function toPts(coords: Coordinates[]): Pt[] {
  return coords.map((c) => ({ x: c.x(), y: c.y() }));
}
