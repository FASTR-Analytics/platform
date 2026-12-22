// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type AlignH,
  type AlignV,
  Coordinates,
  getColor,
  getRectAlignmentCoords,
  Padding,
  type Pt,
  RectCoordsDims,
  unionExtents,
} from "../deps.ts";
import type {
  LineStyle,
  MeasuredText,
  PathSegment,
  PathStyle,
  PointStyle,
  RectStyle,
} from "../render_context.ts";
import type {
  Arrowhead,
  DiagramBoxStyle,
  FigureLabelPrimitive,
  LabelHalo,
  MarkdownBlockRun,
} from "./types.ts";

export function computeBoundsForPoint(
  coords: Coordinates,
  radius: number,
): RectCoordsDims {
  return new RectCoordsDims({
    x: coords.x() - radius,
    y: coords.y() - radius,
    w: radius * 2,
    h: radius * 2,
  });
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };

function emptyBox(): Box {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function include(box: Box, x: number, y: number): void {
  box.minX = Math.min(box.minX, x);
  box.maxX = Math.max(box.maxX, x);
  box.minY = Math.min(box.minY, y);
  box.maxY = Math.max(box.maxY, y);
}

function boxRcd(box: Box): RectCoordsDims | undefined {
  return box.minX > box.maxX ? undefined : new RectCoordsDims({
    x: box.minX,
    y: box.minY,
    w: box.maxX - box.minX,
    h: box.maxY - box.minY,
  });
}

// The rect a label of this alignment occupies around its anchor point, grown
// by its padding.
export function labelBoxRcd(
  mText: MeasuredText,
  position: Coordinates,
  alignH: AlignH,
  alignV: AlignV,
  padding?: Padding,
): RectCoordsDims {
  const textW = mText.dims.w();
  const textH = mText.dims.h();
  const pad = padding ?? new Padding(0);

  let bgX = position.x() - pad.pl();
  let bgY = position.y() - pad.pt();

  if (alignH === "center") bgX -= textW / 2;
  else if (alignH === "right") bgX -= textW;
  if (alignV === "middle") bgY -= textH / 2;
  else if (alignV === "bottom") bgY -= textH;

  return new RectCoordsDims({
    x: bgX,
    y: bgY,
    w: textW + pad.pl() + pad.pr(),
    h: textH + pad.pt() + pad.pb(),
  });
}

// The box text aligned in an anchor rect paints, as rText places it.
export function textBoxInAlignRcd(
  mText: MeasuredText,
  alignRcd: RectCoordsDims,
  alignH: AlignH,
  alignV: AlignV,
): RectCoordsDims {
  return labelBoxRcd(
    mText,
    getRectAlignmentCoords(alignRcd, alignH, alignV),
    alignH,
    alignV,
  );
}

// A text reaches its box; one with no extent paints nothing.
export function textExtent(
  mText: MeasuredText,
  at: Coordinates | RectCoordsDims,
  alignH: AlignH,
  alignV: AlignV = "top",
): RectCoordsDims | undefined {
  if (mText.dims.w() <= 0 || mText.dims.h() <= 0) {
    return undefined;
  }
  return at instanceof RectCoordsDims
    ? textBoxInAlignRcd(mText, at, alignH, alignV)
    : labelBoxRcd(mText, at, alignH, alignV);
}

export function labelWithHaloExtent(
  label: {
    mText: MeasuredText;
    position: Coordinates;
    alignH: AlignH;
    alignV: AlignV;
    halo?: LabelHalo;
  },
): RectCoordsDims | undefined {
  const text = textExtent(
    label.mText,
    label.position,
    label.alignH,
    label.alignV,
  );
  if (label.halo === undefined) {
    return text;
  }
  return unionExtents([
    text,
    rectExtent(
      labelBoxRcd(
        label.mText,
        label.position,
        label.alignH,
        label.alignV,
        label.halo.padding,
      ),
      haloRectStyle(label.halo),
    ),
  ]);
}

export function haloRectStyle(halo: LabelHalo): RectStyle {
  return {
    fillColor: halo.fillColor ?? "transparent",
    strokeColor: halo.borderColor,
    strokeWidth: halo.borderWidth,
    rectRadius: halo.rectRadius,
  };
}

// The chrome of a diagram box, a badge's pill, a connector label's halo, a
// panel, a band or a ring.
type DiagramChrome = Pick<
  DiagramBoxStyle,
  "fillColor" | "strokeColor" | "strokeWidth" | "rectRadius" | "dashed"
>;

// The chrome as a rect paints it, which cannot dash.
export function diagramRectStyle(chrome: DiagramChrome): RectStyle {
  return {
    fillColor: getColor(chrome.fillColor),
    strokeColor: getColor(chrome.strokeColor),
    strokeWidth: chrome.strokeWidth,
    rectRadius: chrome.rectRadius,
  };
}

// The chrome as a path paints it: a dashed rect's, or a ring's outline.
export function diagramFilledPathStyle(chrome: DiagramChrome): PathStyle {
  const stroke = getColor(chrome.strokeColor);
  return {
    fill: { color: getColor(chrome.fillColor) },
    stroke: chrome.strokeWidth > 0 && stroke !== "none"
      ? {
        color: stroke,
        width: chrome.strokeWidth,
        lineDash: chrome.dashed ? "dashed" : "solid",
      }
      : undefined,
  };
}

// A connector's shaft and a bracket: a stroke with no fill.
export function diagramStrokedPathStyle(
  style: Pick<DiagramChrome, "strokeColor" | "strokeWidth" | "dashed">,
): PathStyle {
  return {
    stroke: {
      color: getColor(style.strokeColor),
      width: style.strokeWidth,
      lineDash: style.dashed ? "dashed" : "solid",
    },
  };
}

// A rect's stroke straddles its edge, and a rounded corner's reaches the edge
// lines no further than a square one's.
export function rectExtent(
  rcd: RectCoordsDims,
  style: RectStyle,
): RectCoordsDims | undefined {
  if (style.show === false) {
    return undefined;
  }
  return style.strokeColor && style.strokeWidth && style.strokeWidth > 0
    ? rcd.getPadded(-style.strokeWidth / 2)
    : rcd;
}

const COS_45 = Math.SQRT1_2;
const SIN_60 = Math.sqrt(3) / 2;

// The marks rPoint draws, about the point: a circle, the square and the
// diamond whose corners take miter joins, the triangle whose 60° corners take
// them to twice the half stroke, and the crosses of butt-ended strokes.
export function pointExtent(
  coords: Coordinates,
  style: PointStyle,
): RectCoordsDims | undefined {
  if (style.show === false || style.color === "none") {
    return undefined;
  }
  const r = style.radius;
  const hs = style.strokeWidth > 0 ? style.strokeWidth / 2 : 0;
  const x = coords.x();
  const y = coords.y();
  const square = (half: number) =>
    new RectCoordsDims({ x: x - half, y: y - half, w: 2 * half, h: 2 * half });
  switch (style.pointStyle) {
    case "circle":
      return square(r + hs);
    case "rect":
      return square(r * COS_45 + hs);
    case "rectRot":
      return square(r + hs * Math.SQRT2);
    case "cross":
      return square(Math.max(r, hs));
    case "crossRot":
      return square(r * COS_45 + hs * COS_45);
    case "triangle": {
      const reach = r + 2 * hs;
      return new RectCoordsDims({
        x: x - reach * SIN_60,
        y: y - reach,
        w: 2 * reach * SIN_60,
        h: 1.5 * reach,
      });
    }
  }
}

type Piece =
  | { kind: "line"; p0: Pt; p1: Pt }
  | { kind: "cubic"; p0: Pt; c1: Pt; c2: Pt; p1: Pt };

type Join = "round" | "miter";

// The canvas's default, which rPath strokes with.
const MITER_LIMIT = 10;

function unit(x: number, y: number): Pt | undefined {
  const len = Math.hypot(x, y);
  return len === 0 ? undefined : { x: x / len, y: y / len };
}

function cubicAt(c: Extract<Piece, { kind: "cubic" }>, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return {
    x: a * c.p0.x + b * c.c1.x + d * c.c2.x + e * c.p1.x,
    y: a * c.p0.y + b * c.c1.y + d * c.c2.y + e * c.p1.y,
  };
}

function cubicDerivativeAt(c: Extract<Piece, { kind: "cubic" }>, t: number) {
  const u = 1 - t;
  const along = (p0: number, c1: number, c2: number, p1: number) =>
    3 * (u * u * (c1 - p0) + 2 * u * t * (c2 - c1) + t * t * (p1 - c2));
  return {
    x: along(c.p0.x, c.c1.x, c.c2.x, c.p1.x),
    y: along(c.p0.y, c.c1.y, c.c2.y, c.p1.y),
  };
}

// The derivative's leading coefficient is rounding where it is this small next
// to the others, and the derivative is then linear.
function cubicTurningParameters(
  p0: number,
  c1: number,
  c2: number,
  p1: number,
): number[] {
  const a = c1 - p0;
  const b = c2 - c1;
  const c = p1 - c2;
  const qa = a - 2 * b + c;
  const qb = 2 * (b - a);
  const qc = a;
  const roots = Math.abs(qa) < 1e-12 * (Math.abs(a) + Math.abs(b) + Math.abs(c))
    ? (qb === 0 ? [] : [-qc / qb])
    : (() => {
      const disc = qb * qb - 4 * qa * qc;
      if (disc < 0) return [];
      const s = Math.sqrt(disc);
      return [(-qb - s) / (2 * qa), (-qb + s) / (2 * qa)];
    })();
  return roots.filter((t) => t > 0 && t < 1);
}

function cubicExtremeParameters(c: Extract<Piece, { kind: "cubic" }>) {
  return [
    0,
    1,
    ...cubicTurningParameters(c.p0.x, c.c1.x, c.c2.x, c.p1.x),
    ...cubicTurningParameters(c.p0.y, c.c1.y, c.c2.y, c.p1.y),
  ];
}

// A cubic whose control point sits on its end leaves and reaches it along the
// next distinct point.
function startDirection(piece: Piece): Pt | undefined {
  if (piece.kind === "line") {
    return unit(piece.p1.x - piece.p0.x, piece.p1.y - piece.p0.y);
  }
  return [piece.c1, piece.c2, piece.p1].map((q) =>
    unit(q.x - piece.p0.x, q.y - piece.p0.y)
  ).find((d) => d !== undefined);
}

function endDirection(piece: Piece): Pt | undefined {
  if (piece.kind === "line") {
    return unit(piece.p1.x - piece.p0.x, piece.p1.y - piece.p0.y);
  }
  return [piece.c2, piece.c1, piece.p0].map((q) =>
    unit(piece.p1.x - q.x, piece.p1.y - q.y)
  ).find((d) => d !== undefined);
}

function includeAcross(box: Box, at: Pt, direction: Pt, hs: number): void {
  include(box, at.x - direction.y * hs, at.y + direction.x * hs);
  include(box, at.x + direction.y * hs, at.y - direction.x * hs);
}

// A piece's stroke without its ends' caps: half the width across it at each
// end, which a butt end reaches no further than, and at each point where a
// cubic's coordinate turns.
function includePieceStroke(box: Box, piece: Piece, hs: number): void {
  if (piece.kind === "line") {
    const d = startDirection(piece);
    if (d === undefined) return;
    includeAcross(box, piece.p0, d, hs);
    includeAcross(box, piece.p1, d, hs);
    return;
  }
  for (const t of cubicExtremeParameters(piece)) {
    const at = cubicAt(piece, t);
    const derivative = cubicDerivativeAt(piece, t);
    const d = unit(derivative.x, derivative.y) ??
      (t === 0
        ? startDirection(piece)
        : t === 1
        ? endDirection(piece)
        : undefined);
    if (d === undefined) {
      include(box, at.x - hs, at.y - hs);
      include(box, at.x + hs, at.y + hs);
    } else {
      includeAcross(box, at, d, hs);
    }
  }
}

const AXIS_DIRECTIONS: Pt[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

// Where the stroke turns at a vertex from direction d1 to d2. A round join
// paints the arc between the two segments' outer edges, which reaches past
// their corners only along an axis direction it spans; a miter join reaches
// its tip, 1 / sin(θ/2) of the half width out along the outer bisector, while
// that ratio is within the miter limit, and a bevel no further than the
// corners.
function includeJoin(
  box: Box,
  vertex: Pt,
  d1: Pt,
  d2: Pt,
  hs: number,
  join: Join,
): void {
  const cross = d1.x * d2.y - d1.y * d2.x;
  const dot = d1.x * d2.x + d1.y * d2.y;
  if (Math.abs(cross) < 1e-12 && dot > 0) {
    return;
  }
  if (join === "miter") {
    const sinHalf = Math.hypot(d1.x + d2.x, d1.y + d2.y) / 2;
    const tip = unit(d1.x - d2.x, d1.y - d2.y);
    if (tip === undefined || sinHalf === 0 || 1 / sinHalf > MITER_LIMIT) {
      return;
    }
    include(
      box,
      vertex.x + (tip.x * hs) / sinHalf,
      vertex.y + (tip.y * hs) / sinHalf,
    );
    return;
  }
  const side = cross > 0 ? -1 : 1;
  const o1 = { x: -d1.y * side, y: d1.x * side };
  const o2 = { x: -d2.y * side, y: d2.x * side };
  const middle = unit(o1.x + o2.x, o1.y + o2.y) ?? d1;
  const halfSpan = o1.x * middle.x + o1.y * middle.y;
  for (const e of AXIS_DIRECTIONS) {
    if (e.x * middle.x + e.y * middle.y >= halfSpan - 1e-12) {
      include(box, vertex.x + e.x * hs, vertex.y + e.y * hs);
    }
  }
}

function includeSubpathStroke(
  box: Box,
  pieces: Piece[],
  hs: number,
  join: Join,
): void {
  let previous: Piece | undefined;
  for (const piece of pieces) {
    if (startDirection(piece) === undefined) continue;
    includePieceStroke(box, piece, hs);
    if (previous !== undefined) {
      const d1 = endDirection(previous);
      const d2 = startDirection(piece);
      if (d1 !== undefined && d2 !== undefined) {
        includeJoin(box, piece.p0, d1, d2, hs, join);
      }
    }
    previous = piece;
  }
}

function toPt(c: Coordinates): Pt {
  return { x: c.x(), y: c.y() };
}

function polylinePieces(coords: Coordinates[]): Piece[] {
  const pts = coords.map(toPt);
  return pts.slice(1).map((p1, i) => ({ kind: "line", p0: pts[i], p1 }));
}

// What rLine strokes: round joins and butt ends.
export function polylineStrokeExtent(
  coords: Coordinates[],
  strokeWidth: number,
): RectCoordsDims | undefined {
  if (coords.length < 2 || strokeWidth <= 0) {
    return undefined;
  }
  const box = emptyBox();
  includeSubpathStroke(box, polylinePieces(coords), strokeWidth / 2, "round");
  return boxRcd(box);
}

export function lineExtent(
  coords: Coordinates[],
  style: LineStyle,
): RectCoordsDims | undefined {
  return style.show === false
    ? undefined
    : polylineStrokeExtent(coords, style.strokeWidth);
}

export function polygonFillExtent(
  coords: Coordinates[],
): RectCoordsDims | undefined {
  if (coords.length < 3) {
    return undefined;
  }
  const box = emptyBox();
  for (const c of coords) include(box, c.x(), c.y());
  return boxRcd(box);
}

function pathSubpaths(segments: PathSegment[]): Piece[][] {
  const subpaths: Piece[][] = [];
  let current: Piece[] = [];
  let at: Pt | undefined;
  for (const s of segments) {
    const end = { x: s.x, y: s.y };
    if (s.type === "moveTo" || at === undefined) {
      if (current.length > 0) subpaths.push(current);
      current = [];
      at = end;
      continue;
    }
    current.push(
      s.type === "lineTo" ? { kind: "line", p0: at, p1: end } : {
        kind: "cubic",
        p0: at,
        c1: { x: s.cp1x, y: s.cp1y },
        c2: { x: s.cp2x, y: s.cp2y },
        p1: end,
      },
    );
    at = end;
  }
  if (current.length > 0) subpaths.push(current);
  return subpaths;
}

// What rPath paints: its fill, every subpath closed, reaching each curve's
// true extremes; and its stroke, miter-joined within the canvas's limit and
// butt-ended, since a path has no closing segment of its own.
export function pathExtent(
  segments: PathSegment[],
  style: PathStyle,
): RectCoordsDims | undefined {
  const subpaths = pathSubpaths(segments);
  const box = emptyBox();
  if (style.fill !== undefined && style.fill.color !== "none") {
    for (const piece of subpaths.flat()) {
      const points = piece.kind === "line"
        ? [piece.p0, piece.p1]
        : cubicExtremeParameters(piece).map((t) => cubicAt(piece, t));
      for (const p of points) include(box, p.x, p.y);
    }
  }
  const stroke = style.stroke;
  if (stroke !== undefined && stroke.color !== "none" && stroke.width > 0) {
    for (const pieces of subpaths) {
      includeSubpathStroke(box, pieces, stroke.width / 2, "miter");
    }
  }
  return boxRcd(box);
}

// The furthest a curve may lie from its chords, in the path's DU.
const MAX_CHORD_ERROR = 0.1;

// Wang's formula: a chord across a step h of the parameter lies within h² / 8 of
// the curve's greatest second derivative, which for a cubic is at most 6 times
// the greater second difference of its control points.
function chordSteps({ p0, c1, c2, p1 }: Extract<Piece, { kind: "cubic" }>) {
  const bend = Math.max(
    Math.hypot(p0.x - 2 * c1.x + c2.x, p0.y - 2 * c1.y + c2.y),
    Math.hypot(c1.x - 2 * c2.x + p1.x, c1.y - 2 * c2.y + p1.y),
  );
  return Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / MAX_CHORD_ERROR)));
}

// One polyline for each subpath, through the ends of its segments and points on
// its curves. No subpath is closed.
export function flattenPathSegments(segments: PathSegment[]): Pt[][] {
  return pathSubpaths(segments).map((pieces) => [
    pieces[0].p0,
    ...pieces.flatMap((piece) => {
      if (piece.kind === "line") {
        return [piece.p1];
      }
      const steps = chordSteps(piece);
      return Array.from(
        { length: steps },
        (_, i) => cubicAt(piece, (i + 1) / steps),
      );
    }),
  ]);
}

// Wings extend backward from the tip at ±150° from the forward direction, ±30°
// from the backward one: the V the painter strokes, tip in the middle.
export function arrowheadCoords(arrowhead: Arrowhead): Coordinates[] {
  const backwardAngle = arrowhead.angle + Math.PI;
  const wingAngle = Math.PI / 6;
  const wing = (angle: number) =>
    arrowhead.position.getOffsetted({
      right: Math.cos(angle) * arrowhead.size,
      bottom: Math.sin(angle) * arrowhead.size,
    });
  return [
    wing(backwardAngle + wingAngle),
    arrowhead.position,
    wing(backwardAngle - wingAngle),
  ];
}

export function arrowheadExtent(
  arrowhead: Arrowhead,
  strokeWidth: number,
): RectCoordsDims | undefined {
  return arrowhead.size === 0
    ? undefined
    : polylineStrokeExtent(arrowheadCoords(arrowhead), strokeWidth);
}

// Strokes are centred on the path, so the line stops half its width short of
// each end that carries an arrowhead.
export function lineWithArrowheadsCoords(
  pathCoords: Coordinates[],
  strokeWidth: number,
  arrowheads: { start?: Arrowhead; end?: Arrowhead } | undefined,
): Coordinates[] {
  const halfStroke = strokeWidth / 2;
  const adjusted = [...pathCoords];
  if (arrowheads?.start) {
    const angle = arrowheads.start.angle;
    adjusted[0] = adjusted[0].getOffsetted({
      right: Math.cos(angle) * halfStroke,
      bottom: Math.sin(angle) * halfStroke,
    });
  }
  if (arrowheads?.end) {
    const angle = arrowheads.end.angle;
    const last = adjusted.length - 1;
    adjusted[last] = adjusted[last].getOffsetted({
      right: -Math.cos(angle) * halfStroke,
      bottom: -Math.sin(angle) * halfStroke,
    });
  }
  return adjusted;
}

export function lineWithArrowheadsExtent(
  pathCoords: Coordinates[],
  style: LineStyle,
  arrowheads: { start?: Arrowhead; end?: Arrowhead } | undefined,
): RectCoordsDims | undefined {
  if (pathCoords.length < 2) {
    return undefined;
  }
  return unionExtents([
    lineExtent(
      lineWithArrowheadsCoords(pathCoords, style.strokeWidth, arrowheads),
      style,
    ),
    ...[arrowheads?.start, arrowheads?.end].map((a) =>
      a === undefined || style.show === false
        ? undefined
        : arrowheadExtent(a, style.strokeWidth)
    ),
  ]);
}

// Where the segment a→b first meets `box`, as a parameter in [0, 1]. Returns 1
// when it never enters — including the case that matters most, a segment that
// only touches the box at its own endpoint, so the caller can hand back `b`
// untouched rather than recomputing it and drifting by an ulp.
function segmentEntryParam(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: RectCoordsDims,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  let tEnter = 0;
  let tExit = 1;
  // Liang–Barsky: p < 0 is an entering boundary, p > 0 a leaving one.
  const slab = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > tExit) return false;
      if (r > tEnter) tEnter = r;
    } else {
      if (r < tEnter) return false;
      if (r < tExit) tExit = r;
    }
    return true;
  };
  if (!slab(-dx, ax - box.x())) return 1;
  if (!slab(dx, box.x() + box.w() - ax)) return 1;
  if (!slab(-dy, ay - box.y())) return 1;
  if (!slab(dy, box.y() + box.h() - ay)) return 1;
  return tEnter;
}

// The leader a figure label draws: its line from the element toward the
// label, stopped `gap` short of where it first meets the label's padded box.
//
// The gap shortening runs along the FINAL segment (via → to when an elbow is
// present), so the stub always backs away from the label. `to` is only
// reliably on the OUTSIDE of the label for the flank placer, whose `to` is the
// padded near edge approached horizontally. A nearest-point leader ends at the
// padded box's own point nearest the silhouette, which can be any corner — and
// where the shape has pushed a label sideways, the straight run from the
// anchor reaches the box's near edge well before that corner. So clamp to
// where the segment first meets the padded box and measure the stub from
// there. A segment that only touches the box at `to` yields `to` itself, which
// is why flank leaders come out pixel-identical. Where the elbow's horizontal
// run is shorter than the gap (a tight calloutMargin), the radial part is kept
// and the leader stops at the elbow rather than being dropped.
export function figureLabelLeaderCoords(
  label: Pick<
    FigureLabelPrimitive,
    "leaderLine" | "mText" | "position" | "alignH" | "alignV" | "halo"
  >,
): Coordinates[] | undefined {
  const leader = label.leaderLine;
  if (leader === undefined) {
    return undefined;
  }
  const { from, via, to, gap } = leader;
  const tail = via ?? from;
  const box = labelBoxRcd(
    label.mText,
    label.position,
    label.alignH,
    label.alignV,
    label.halo?.padding,
  );
  const tEnter = segmentEntryParam(tail.x(), tail.y(), to.x(), to.y(), box);
  const end = tEnter >= 1 ? to : new Coordinates([
    tail.x() + (to.x() - tail.x()) * tEnter,
    tail.y() + (to.y() - tail.y()) * tEnter,
  ]);
  const dx = end.x() - tail.x();
  const dy = end.y() - tail.y();
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > gap) {
    const ratio = gap / dist;
    const shortenedTo = new Coordinates([
      end.x() - dx * ratio,
      end.y() - dy * ratio,
    ]);
    return via ? [from, via, shortenedTo] : [from, shortenedTo];
  }
  return via ? [from, via] : undefined;
}

// A markdown run's text box: its width, from its ascent to its descent.
export function markdownRunRcd(
  run: Pick<
    MarkdownBlockRun,
    "x" | "baseline" | "width" | "ascent" | "descent"
  >,
): RectCoordsDims {
  return new RectCoordsDims({
    x: run.x,
    y: run.baseline - run.ascent,
    w: run.width,
    h: run.ascent + run.descent,
  });
}

const MARKDOWN_UNDERLINE_STROKE_WIDTH = 1;

export function markdownRunUnderline(
  { x, width, underline }: MarkdownBlockRun,
): { coords: Coordinates[]; style: LineStyle } | undefined {
  return underline && {
    coords: [
      new Coordinates({ x, y: underline.y }),
      new Coordinates({ x: x + width, y: underline.y }),
    ],
    style: {
      strokeColor: underline.color,
      strokeWidth: MARKDOWN_UNDERLINE_STROKE_WIDTH,
      lineDash: "solid",
    },
  };
}

// A run of spaces paints nothing but its underline.
export function markdownRunExtent(
  run: MarkdownBlockRun,
): RectCoordsDims | undefined {
  const underline = markdownRunUnderline(run);
  return unionExtents([
    run.text.trim() === "" ? undefined : markdownRunRcd(run),
    underline && lineExtent(underline.coords, underline.style),
  ]);
}
