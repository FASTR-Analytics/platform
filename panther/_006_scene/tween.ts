// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  Color,
  getColor,
  lerp,
  Padding,
  RectCoordsDims,
  translatePrimitive,
  tween,
} from "./deps.ts";
import type {
  ColorKeyOrString,
  DiagramBadgeStyle,
  DiagramBoxPrimitive,
  DiagramBoxStyle,
  DiagramConnectorPrimitive,
  DiagramRegionPrimitive,
  DiagramTextPrimitive,
  PathSpec,
  PhaseProgress,
  Primitive,
  Pt,
  Rect,
  RenderContext,
  SurroundsPrimitive,
  TextInfoUnkeyed,
} from "./deps.ts";
import { elementIdentityKey, isCustomElement } from "./types.ts";
import type { CustomElement, Scene, SceneElement } from "./types.ts";
import { lowerScene } from "./lower.ts";
import { drawCustomElements } from "./custom_elements.ts";
import {
  measureDiagramBox,
  measureDiagramConnector,
  measureDiagramRegion,
  measureDiagramText,
} from "./measure_elements.ts";

function begun(ph: PhaseProgress): boolean {
  return ph.exit > 0 || ph.move > 0 || ph.enter > 0;
}

function complete(ph: PhaseProgress): boolean {
  return ph.exit >= 1 && ph.move >= 1 && ph.enter >= 1;
}

// The scene between `a` and `b` at the transition's phase progress, elements
// paired by identity, their item and their part: a departing element fades
// out over the exit, a paired one moves over the move, an arriving one fades
// in at its destination over the enter. A departing or an arriving element
// keeps its own resolved style and measure. A paired box, region or text
// moves, what it is measured from interpolating (its rect, its lengths, its
// colours by channel, its text colours among them) and the element measured
// again from that; a paired connector's path interpolates through
// _001_geometry's tween; a paired custom element moves and is redrawn, the
// source's draw for the first half of the move and the target's after. A pair
// that cannot morph (a box whose content differs, a text whose text or
// rotation differs, a region whose shape, label text or ring counts differ)
// is two elements, one departing and one arriving, as an unpaired one is. An
// element with no item is never paired by identity: it is held, its colours
// and its opacity interpolating, with the first unheld element with no item
// of the other scene that is equal to it (sameDrawing), and otherwise departs
// or arrives; a custom element with no item, whose draw cannot be compared,
// is never held. The frame's corner and size interpolate on the move.
export function tweenScene(
  rc: RenderContext,
  a: Scene,
  b: Scene,
  ph: PhaseProgress,
): Scene {
  if (!begun(ph)) {
    return a;
  }
  if (complete(ph)) {
    return b;
  }
  const partnerOf = pairElements(a.elements, b.elements);
  const morphed = new Set<number>();
  const elements: SceneElement[] = [];
  const push = (el: SceneElement, alpha: number) => {
    if (alpha <= 0) {
      return;
    }
    elements.push(
      alpha >= 1 ? el : { ...el, opacity: alpha * (el.opacity ?? 1) },
    );
  };
  a.elements.forEach((ea, i) => {
    const j = partnerOf.get(i);
    const between = j === undefined
      ? undefined
      : morph(rc, ea, b.elements[j], ph.move);
    if (j !== undefined && between !== undefined) {
      morphed.add(j);
      elements.push(between);
    } else {
      push(ea, 1 - ph.exit);
    }
  });
  b.elements.forEach((eb, j) => {
    if (!morphed.has(j)) {
      push(eb, ph.enter);
    }
  });
  return {
    frame: lerpRect(a.frame, b.frame, ph.move),
    elements,
  };
}

// Each element of `a` by its index, to the index of its partner in `b`: the
// element of its identity, or, for an element with no item, the first
// unpartnered element with no item equal to it.
function pairElements(
  a: SceneElement[],
  b: SceneElement[],
): Map<number, number> {
  const byIdentity = new Map<string, number>();
  const unheld = new Map<string, number[]>();
  b.forEach((eb, j) => {
    const identity = elementIdentityKey(eb);
    if (identity !== undefined) {
      byIdentity.set(identity, j);
      return;
    }
    const drawing = sameDrawingKey(eb);
    if (drawing !== undefined) {
      unheld.set(drawing, [...(unheld.get(drawing) ?? []), j]);
    }
  });
  const partnerOf = new Map<number, number>();
  a.forEach((ea, i) => {
    const identity = elementIdentityKey(ea);
    if (identity !== undefined) {
      const j = byIdentity.get(identity);
      if (j !== undefined) {
        partnerOf.set(i, j);
      }
      return;
    }
    const drawing = sameDrawingKey(ea);
    const j = drawing === undefined ? undefined : unheld.get(drawing)?.shift();
    if (j !== undefined) {
      partnerOf.set(i, j);
    }
  });
  return partnerOf;
}

// Colours, opacities and the key are what may differ between two elements
// with no item that draw the same thing: they are equal in type, geometry and
// text when they are equal with those set aside.
const SET_ASIDE = new Set([
  "key",
  "opacity",
  "fillColor",
  "strokeColor",
  "textColor",
  "color",
]);

// The element with its colours, opacities and key set aside, numbers to a
// thousandth of a unit, so two elements that draw the same thing share it. A
// custom element has none, since its draw cannot be compared.
function sameDrawingKey(el: SceneElement): string | undefined {
  if (isCustomElement(el)) {
    return undefined;
  }
  return JSON.stringify(
    el,
    (key, value) =>
      SET_ASIDE.has(key)
        ? undefined
        : typeof value === "number"
        ? Math.round(value * 1000) / 1000
        : value,
  );
}

// `t` is the move's progress.
function morph(
  rc: RenderContext,
  a: SceneElement,
  b: SceneElement,
  t: number,
): SceneElement | undefined {
  if (isCustomElement(a) || isCustomElement(b)) {
    return isCustomElement(a) && isCustomElement(b)
      ? morphCustom(a, b, t)
      : undefined;
  }
  if (a.type === "diagram-box" && b.type === "diagram-box") {
    return morphBox(rc, a, b, t);
  }
  if (a.type === "diagram-region" && b.type === "diagram-region") {
    return morphRegion(rc, a, b, t);
  }
  if (a.type === "diagram-connector" && b.type === "diagram-connector") {
    return morphConnector(rc, a, b, t);
  }
  if (a.type === "diagram-text" && b.type === "diagram-text") {
    return morphText(rc, a, b, t);
  }
  return undefined;
}

function morphBox(
  rc: RenderContext,
  a: DiagramBoxPrimitive,
  b: DiagramBoxPrimitive,
  t: number,
): DiagramBoxPrimitive | undefined {
  if (!sameJson(a.content, b.content)) {
    return undefined;
  }
  return measureDiagramBox(rc, {
    item: b.item,
    zIndex: b.zIndex,
    opacity: lerpOpacity(a.opacity, b.opacity, t),
    bounds: lerpRcd(a.bounds, b.bounds, t),
    content: b.content,
    style: lerpBoxStyle(a.style, b.style, t),
  });
}

function morphRegion(
  rc: RenderContext,
  a: DiagramRegionPrimitive,
  b: DiagramRegionPrimitive,
  t: number,
): DiagramRegionPrimitive | undefined {
  if (
    a.shape !== b.shape || a.label?.text !== b.label?.text ||
    (a.outline === undefined) !== (b.outline === undefined) ||
    (a.outline !== undefined && b.outline !== undefined &&
      (a.outline.length !== b.outline.length ||
        a.outline.some((ring, i) =>
          ring.points.length !== b.outline![i].points.length
        )))
  ) {
    return undefined;
  }
  const al = a.label;
  const bl = b.label;
  return measureDiagramRegion(rc, {
    item: b.item,
    zIndex: b.zIndex,
    opacity: lerpOpacity(a.opacity, b.opacity, t),
    rect: lerpRcd(a.rect, b.rect, t),
    shape: b.shape,
    side: b.side,
    outline: a.outline === undefined || b.outline === undefined
      ? undefined
      : a.outline.map((ring, i) => lerpRing(ring, b.outline![i], t)),
    style: lerpRegionStyle(a.style, b.style, t),
    label: al === undefined || bl === undefined ? undefined : {
      text: bl.text,
      ti: lerpTextInfo(al.ti, bl.ti, t),
      at: al.at === undefined || bl.at === undefined
        ? bl.at
        : lerpRcd(al.at, bl.at, t),
    },
  });
}

function morphConnector(
  rc: RenderContext,
  a: DiagramConnectorPrimitive,
  b: DiagramConnectorPrimitive,
  t: number,
): DiagramConnectorPrimitive {
  return measureDiagramConnector(rc, {
    item: b.item,
    zIndex: b.zIndex,
    opacity: lerpOpacity(a.opacity, b.opacity, t),
    path: tween(a.path, b.path, t),
    heads: b.heads,
    style: lerpConnectorStyle(a.style, b.style, t),
    label: lerpConnectorLabel(a.label, b.label, t),
  });
}

// A label of the same text on both sides moves along the path and mixes its
// colours; any other label is the source's for the first half of the move and
// the target's after.
function lerpConnectorLabel(
  a: DiagramConnectorPrimitive["label"],
  b: DiagramConnectorPrimitive["label"],
  t: number,
):
  | Pick<
    NonNullable<DiagramConnectorPrimitive["label"]>,
    "text" | "t" | "ti" | "padding" | "fillColor"
  >
  | undefined {
  if (a !== undefined && b !== undefined && a.text === b.text) {
    return {
      text: b.text,
      t: lerp(a.t, b.t, t),
      ti: lerpTextInfo(a.ti, b.ti, t),
      padding: lerpPadding(a.padding, b.padding, t),
      fillColor: mixColor(a.fillColor, b.fillColor, t),
    };
  }
  const label = t < 0.5 ? a : b;
  return label === undefined ? undefined : {
    text: label.text,
    t: label.t,
    ti: label.ti,
    padding: label.padding,
    fillColor: label.fillColor,
  };
}

function morphText(
  rc: RenderContext,
  a: DiagramTextPrimitive,
  b: DiagramTextPrimitive,
  t: number,
): DiagramTextPrimitive | undefined {
  if (a.text !== b.text || a.rotation !== b.rotation) {
    return undefined;
  }
  return measureDiagramText(rc, {
    item: b.item,
    zIndex: b.zIndex,
    opacity: lerpOpacity(a.opacity, b.opacity, t),
    alignRcd: lerpRcd(a.alignRcd, b.alignRcd, t),
    text: b.text,
    ti: lerpTextInfo(a.ti, b.ti, t),
    rotation: b.rotation,
    alignH: b.alignH,
    alignV: b.alignV,
  });
}

function morphCustom(
  a: CustomElement,
  b: CustomElement,
  t: number,
): CustomElement {
  return {
    ...b,
    rect: lerpRcd(a.rect, b.rect, t),
    draw: t < 0.5 ? a.draw : b.draw,
    opacity: lerpOpacity(a.opacity, b.opacity, t),
  };
}

////////////////////////////////////////////////////////////////////////////////
//    Interpolation
////////////////////////////////////////////////////////////////////////////////

function lerpRect(a: Rect, b: Rect, t: number): Rect {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    w: lerp(a.w, b.w, t),
    h: lerp(a.h, b.h, t),
  };
}

function lerpRcd(
  a: RectCoordsDims,
  b: RectCoordsDims,
  t: number,
): RectCoordsDims {
  return new RectCoordsDims(lerpRect(a.asObject(), b.asObject(), t));
}

// A closed ring's corners belong to its vertices (the closing segment is
// implied), so a ring interpolates vertex by vertex, never through the
// open-path tween.
function lerpRing(a: PathSpec, b: PathSpec, t: number): PathSpec {
  return {
    points: a.points.map((p, i) => ({
      x: lerp(p.x, b.points[i].x, t),
      y: lerp(p.y, b.points[i].y, t),
    })),
    corners: a.corners.map((r, i) => lerp(r, b.corners[i] ?? 0, t)),
  };
}

function lerpOpacity(
  a: number | undefined,
  b: number | undefined,
  t: number,
): number | undefined {
  if (a === undefined && b === undefined) {
    return undefined;
  }
  return lerp(a ?? 1, b ?? 1, t);
}

function lerpPadding(a: Padding, b: Padding, t: number): Padding {
  return new Padding({
    top: lerp(a.pt(), b.pt(), t),
    right: lerp(a.pr(), b.pr(), t),
    bottom: lerp(a.pb(), b.pb(), t),
    left: lerp(a.pl(), b.pl(), t),
  });
}

// Two colours mixed by channel; a colour that does not parse (transparent,
// none) switches halfway.
function mixColor(
  a: ColorKeyOrString,
  b: ColorKeyOrString,
  t: number,
): ColorKeyOrString {
  if (sameJson(a, b)) {
    return b;
  }
  try {
    const ra = Color.strToRgba(getColor(a));
    const rb = Color.strToRgba(getColor(b));
    const r = Math.round(lerp(ra.r, rb.r, t));
    const g = Math.round(lerp(ra.g, rb.g, t));
    const bl = Math.round(lerp(ra.b, rb.b, t));
    return `rgba(${r}, ${g}, ${bl}, ${lerp(ra.a, rb.a, t)})`;
  } catch {
    return t < 0.5 ? a : b;
  }
}

// A colour set on one side only switches halfway, as one that does not
// parse does.
function mixOptionalColor(
  a: ColorKeyOrString | undefined,
  b: ColorKeyOrString | undefined,
  t: number,
): ColorKeyOrString | undefined {
  if (a === undefined || b === undefined) {
    return t < 0.5 ? a : b;
  }
  return mixColor(a, b, t);
}

// The target's text with its colour mixed, resolved as a text colour is.
function lerpTextInfo(
  a: TextInfoUnkeyed,
  b: TextInfoUnkeyed,
  t: number,
): TextInfoUnkeyed {
  return a.color === b.color
    ? b
    : { ...b, color: getColor(mixColor(a.color, b.color, t)) };
}

// Badge styles pair by index: a morph needs the same content on both sides,
// so the boxes have the same badges. A style present on one side only is
// the target's.
function lerpBadgeStyles(
  a: DiagramBadgeStyle[] | undefined,
  b: DiagramBadgeStyle[] | undefined,
  t: number,
): DiagramBadgeStyle[] | undefined {
  if (a === undefined || b === undefined) {
    return b;
  }
  return b.map((sb, i) => {
    const sa = a[i];
    if (sa === undefined) {
      return sb;
    }
    return {
      fillColor: mixOptionalColor(sa.fillColor, sb.fillColor, t),
      strokeColor: mixOptionalColor(sa.strokeColor, sb.strokeColor, t),
      textColor: mixOptionalColor(sa.textColor, sb.textColor, t),
      opacity: lerpOpacity(sa.opacity, sb.opacity, t),
    };
  });
}

function lerpBoxStyle(
  a: DiagramBoxStyle,
  b: DiagramBoxStyle,
  t: number,
): DiagramBoxStyle {
  return {
    ...b,
    fillColor: mixColor(a.fillColor, b.fillColor, t),
    strokeColor: mixColor(a.strokeColor, b.strokeColor, t),
    strokeWidth: lerp(a.strokeWidth, b.strokeWidth, t),
    rectRadius: lerp(a.rectRadius, b.rectRadius, t),
    padding: lerpPadding(a.padding, b.padding, t),
    textGap: lerp(a.textGap, b.textGap, t),
    text: {
      title: lerpTextInfo(a.text.title, b.text.title, t),
      sub: lerpTextInfo(a.text.sub, b.text.sub, t),
      line: lerpTextInfo(a.text.line, b.text.line, t),
      badge: lerpTextInfo(a.text.badge, b.text.badge, t),
    },
    badge: {
      fillColor: mixColor(a.badge.fillColor, b.badge.fillColor, t),
      strokeColor: mixColor(a.badge.strokeColor, b.badge.strokeColor, t),
      strokeWidth: lerp(a.badge.strokeWidth, b.badge.strokeWidth, t),
      padding: lerpPadding(a.badge.padding, b.badge.padding, t),
      gap: lerp(a.badge.gap, b.badge.gap, t),
    },
    badges: lerpBadgeStyles(a.badges, b.badges, t),
  };
}

function lerpRegionStyle(
  a: DiagramRegionPrimitive["style"],
  b: DiagramRegionPrimitive["style"],
  t: number,
): DiagramRegionPrimitive["style"] {
  return {
    ...b,
    fillColor: mixColor(a.fillColor, b.fillColor, t),
    strokeColor: mixColor(a.strokeColor, b.strokeColor, t),
    strokeWidth: lerp(a.strokeWidth, b.strokeWidth, t),
    rectRadius: lerp(a.rectRadius, b.rectRadius, t),
    depth: a.depth === undefined || b.depth === undefined
      ? b.depth
      : lerp(a.depth, b.depth, t),
    labelInset: lerp(a.labelInset, b.labelInset, t),
  };
}

function lerpConnectorStyle(
  a: DiagramConnectorPrimitive["style"],
  b: DiagramConnectorPrimitive["style"],
  t: number,
): DiagramConnectorPrimitive["style"] {
  return {
    ...b,
    strokeColor: mixColor(a.strokeColor, b.strokeColor, t),
    strokeWidth: lerp(a.strokeWidth, b.strokeWidth, t),
    headSize: lerp(a.headSize, b.headSize, t),
  };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

////////////////////////////////////////////////////////////////////////////////
//    Frames
////////////////////////////////////////////////////////////////////////////////

// A figure's scene at the shrink factor and the origin it was lowered at, and
// its surrounds' primitives, which the caller passes because a figure's
// surrounds are measured above this module.
export type TransitionSide = {
  scene: Scene;
  sf: number;
  origin: Pt;
  surrounds: SurroundsPrimitive[];
};

export type TransitionFrame = {
  scene: Scene;
  sf: number;
  origin: Pt;
  // The tween's lowered elements, then the two sides' surrounds paired by
  // part.
  primitives: Primitive[];
};

// One frame of the transition from `from` to `to` at the given phase
// progress: the tweened scene, lowered at the shrink factor and the origin
// the two sides interpolate to on the move (so the first frame is the source
// picture exactly and the last the target's), each element in the style it
// was resolved in; then the surrounds, which follow the same phases.
export function lowerTransitionFrame(
  rc: RenderContext,
  from: TransitionSide,
  to: TransitionSide,
  ph: PhaseProgress,
): TransitionFrame {
  const scene = tweenScene(rc, from.scene, to.scene, ph);
  const sf = lerp(from.sf, to.sf, ph.move);
  const origin = {
    x: lerp(from.origin.x, to.origin.x, ph.move),
    y: lerp(from.origin.y, to.origin.y, ph.move),
  };
  return {
    scene,
    sf,
    origin,
    primitives: [
      ...drawCustomElements(rc, lowerScene(scene, sf, origin), sf).primitives,
      ...surroundsFrame(from.surrounds, to.surrounds, ph),
    ],
  };
}
function surroundsFrame(
  a: SurroundsPrimitive[],
  b: SurroundsPrimitive[],
  ph: PhaseProgress,
): Primitive[] {
  const byKeyB = new Map(b.map((p) => [p.key, p]));
  const matched = new Set<string>();
  const out: Primitive[] = [];
  for (const pa of a) {
    const pb = byKeyB.get(pa.key);
    if (pb !== undefined && sameSurround(pa, pb)) {
      matched.add(pa.key);
      out.push(
        translatePrimitive(
          pb,
          lerp(pa.bounds.x() - pb.bounds.x(), 0, ph.move),
          lerp(pa.bounds.y() - pb.bounds.y(), 0, ph.move),
        ),
      );
    } else {
      out.push(...faded(pa, 1 - ph.exit, `surrounds:from/${pa.key}`));
    }
  }
  for (const pb of byKeyB.values()) {
    if (!matched.has(pb.key)) {
      out.push(...faded(pb, ph.enter, `surrounds:to/${pb.key}`));
    }
  }
  return out;
}

function faded(p: Primitive, alpha: number, group: string): Primitive[] {
  if (alpha <= 0) {
    return [];
  }
  return [alpha >= 1 ? p : { ...p, opacity: alpha, group }];
}

// Two parts are the same when they paint the same. Translating to the origin
// leaves floating-point residue, so numbers compare to a thousandth of a unit.
function sameSurround(a: SurroundsPrimitive, b: SurroundsPrimitive): boolean {
  const atOrigin = (p: SurroundsPrimitive) =>
    JSON.stringify(
      translatePrimitive(p, -p.bounds.x(), -p.bounds.y()),
      (_key, value) =>
        typeof value === "number" ? Math.round(value * 1000) / 1000 : value,
    );
  return atOrigin(a) === atOrigin(b);
}
