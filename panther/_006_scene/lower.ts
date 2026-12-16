// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  boundsOfPoints,
  getPrimitiveParts,
  reachPastAxes,
  RectCoordsDims,
  unionRects,
} from "./deps.ts";
import type {
  DiagramBoxPrimitive,
  DiagramConnectorPrimitive,
  DiagramPrimitive,
  DiagramRegionPrimitive,
  DiagramSide,
  DiagramTextPrimitive,
  Pt,
  Rect,
} from "./deps.ts";
import { isCustomElement } from "./types.ts";
import type { Scene, SceneElement } from "./types.ts";
import {
  scaleArrowhead,
  scaleCoords,
  scaleMText,
  scalePath,
  scaleRcd,
  scaleSegments,
  scaleTextInfo,
} from "./_internal/geometry.ts";

// Places every element in the body rect (placeElement), `origin` being where
// the scene's origin lands, and keys it by its type and its place in the
// scene: `box-3`, `connector-4`, `region-0`, `text-7`, `custom-2`. A custom
// element is returned with its rect placed, for drawCustomElements to draw at
// it. An element at opacity 0 is left out, so it is neither painted nor hit
// nor overflows, and its rect still holds its place in the frame.
export function lowerScene(
  scene: Scene,
  sf: number,
  origin: Pt,
): SceneElement[] {
  return scene.elements.flatMap((element, n): SceneElement[] =>
    element.opacity === 0 ? [] : [{
      ...placeElement(element, sf, origin),
      key: `${keyPrefix(element)}-${n}`,
    }]
  );
}

function keyPrefix(element: SceneElement): string {
  if (isCustomElement(element)) {
    return "custom";
  }
  switch (element.type) {
    case "diagram-box":
      return "box";
    case "diagram-connector":
      return "connector";
    case "diagram-region":
      return "region";
    case "diagram-text":
      return "text";
  }
}

////////////////////////////////////////////////////////////////////////////////
//    Placing
////////////////////////////////////////////////////////////////////////////////

// The element at sf, with the scene's origin at `origin`: x' = origin.x + x ×
// sf for every coordinate, every length × sf, every measured text scaled. At
// sf 1 it is the element moved by `origin`.
export function placeElement(
  el: SceneElement,
  sf: number,
  origin: Pt,
): SceneElement {
  if (isCustomElement(el)) {
    return { ...el, rect: scaleRcd(el.rect, sf, origin) };
  }
  const placed = placePrimitive(el, sf, origin);
  return placed.item === undefined
    ? placed
    : { ...placed, hitBounds: scaleRcd(placed.hitBounds, sf, origin) };
}

function placePrimitive(
  el: DiagramPrimitive,
  sf: number,
  origin: Pt,
): DiagramPrimitive {
  switch (el.type) {
    case "diagram-box":
      return placeBox(el, sf, origin);
    case "diagram-connector":
      return placeConnector(el, sf, origin);
    case "diagram-region":
      return placeRegion(el, sf, origin);
    case "diagram-text":
      return placeText(el, sf, origin);
  }
}

function placeBox(
  el: DiagramBoxPrimitive,
  sf: number,
  origin: Pt,
): DiagramBoxPrimitive {
  const { style } = el;
  return {
    ...el,
    bounds: scaleRcd(el.bounds, sf, origin),
    style: {
      ...style,
      strokeWidth: style.strokeWidth * sf,
      rectRadius: style.rectRadius * sf,
      padding: style.padding.toScaled(sf),
      textGap: style.textGap * sf,
      text: {
        title: scaleTextInfo(style.text.title, sf),
        sub: scaleTextInfo(style.text.sub, sf),
        line: scaleTextInfo(style.text.line, sf),
        badge: scaleTextInfo(style.text.badge, sf),
      },
      badge: {
        ...style.badge,
        strokeWidth: style.badge.strokeWidth * sf,
        padding: style.badge.padding.toScaled(sf),
        gap: style.badge.gap * sf,
      },
    },
    rcd: scaleRcd(el.rcd, sf, origin),
    path: el.path === undefined
      ? undefined
      : scaleSegments(el.path, sf, origin),
    texts: el.texts.map((t) => ({
      mText: scaleMText(t.mText, sf),
      position: scaleCoords(t.position, sf, origin),
    })),
    badges: el.badges.map((b) => ({
      ...b,
      rcd: scaleRcd(b.rcd, sf, origin),
      mText: scaleMText(b.mText, sf),
    })),
    contentH: el.contentH * sf,
  };
}

function placeConnector(
  el: DiagramConnectorPrimitive,
  sf: number,
  origin: Pt,
): DiagramConnectorPrimitive {
  const { label, arrowheads } = el;
  return {
    ...el,
    bounds: scaleRcd(el.bounds, sf, origin),
    path: scalePath(el.path, sf, origin),
    style: {
      ...el.style,
      strokeWidth: el.style.strokeWidth * sf,
      headSize: el.style.headSize * sf,
    },
    label: label === undefined ? undefined : {
      ...label,
      ti: scaleTextInfo(label.ti, sf),
      padding: label.padding.toScaled(sf),
      mText: scaleMText(label.mText, sf),
      position: scaleCoords(label.position, sf, origin),
      rcd: scaleRcd(label.rcd, sf, origin),
    },
    pathSegments: scaleSegments(el.pathSegments, sf, origin),
    arrowheads: arrowheads === undefined ? undefined : {
      start: arrowheads.start === undefined
        ? undefined
        : scaleArrowhead(arrowheads.start, sf, origin),
      end: arrowheads.end === undefined
        ? undefined
        : scaleArrowhead(arrowheads.end, sf, origin),
    },
  };
}

function placeRegion(
  el: DiagramRegionPrimitive,
  sf: number,
  origin: Pt,
): DiagramRegionPrimitive {
  const { style, label } = el;
  return {
    ...el,
    bounds: scaleRcd(el.bounds, sf, origin),
    rect: scaleRcd(el.rect, sf, origin),
    outline: el.outline?.map((ring) => scalePath(ring, sf, origin)),
    style: {
      ...style,
      strokeWidth: style.strokeWidth * sf,
      rectRadius: style.rectRadius * sf,
      depth: style.depth === undefined ? undefined : style.depth * sf,
      labelInset: style.labelInset * sf,
    },
    label: label === undefined ? undefined : {
      ...label,
      ti: scaleTextInfo(label.ti, sf),
      at: label.at === undefined ? undefined : scaleRcd(label.at, sf, origin),
      mText: scaleMText(label.mText, sf),
      position: scaleCoords(label.position, sf, origin),
    },
    rcd: el.rcd === undefined ? undefined : scaleRcd(el.rcd, sf, origin),
    paths: el.paths?.map((segments) => scaleSegments(segments, sf, origin)),
  };
}

function placeText(
  el: DiagramTextPrimitive,
  sf: number,
  origin: Pt,
): DiagramTextPrimitive {
  return {
    ...el,
    bounds: scaleRcd(el.bounds, sf, origin),
    alignRcd: scaleRcd(el.alignRcd, sf, origin),
    ti: scaleTextInfo(el.ti, sf),
    mText: scaleMText(el.mText, sf),
  };
}

////////////////////////////////////////////////////////////////////////////////
//    Extents
////////////////////////////////////////////////////////////////////////////////

// The rect an element paints at scale 1, from the scene's origin, worked out
// from its measured fields: a box's, a custom element's and a panel's, band's
// or ring's rect, and a text's align rect; the points a connector runs
// through, with all it paints, its stroke, its joins, its heads and its
// label's halo; a bracket's rect with its depth on its side, with its label.
export function elementExtent(element: SceneElement): Rect {
  if (isCustomElement(element)) {
    return element.rect.asObject();
  }
  const painted = (own: Rect) =>
    rectHolding(
      own,
      getPrimitiveParts(element).map(({ extent }) => extent.asObject()),
    );
  switch (element.type) {
    case "diagram-box":
      return element.bounds.asObject();
    case "diagram-text":
      return element.alignRcd.asObject();
    case "diagram-connector":
      return painted(boundsOfPoints(element.path.points, 0).asObject());
    case "diagram-region":
      return element.shape === "bracket"
        ? painted(
          bracketSpan(
            element.rect.asObject(),
            element.side ?? "right",
            element.style.depth ?? 0,
          ),
        )
        : element.rect.asObject();
  }
}

// `r` grown to hold each rect that reaches past it by more than rounding, so
// one at its edge leaves its numbers as they are.
export function rectHolding(r: Rect, rects: Rect[]): Rect {
  const within = new RectCoordsDims(r);
  const past = rects.filter((e) =>
    reachPastAxes(new RectCoordsDims(e), within).length > 0
  );
  return past.length === 0 ? r : unionRects([r, ...past]);
}

// The rect a bracket spans: the rect it groups, grown by its depth on its
// side.
function bracketSpan(r: Rect, side: DiagramSide, depth: number): Rect {
  switch (side) {
    case "right":
      return { ...r, w: r.w + depth };
    case "left":
      return { ...r, x: r.x - depth, w: r.w + depth };
    case "bottom":
      return { ...r, h: r.h + depth };
    case "top":
      return { ...r, y: r.y - depth, h: r.h + depth };
  }
}
