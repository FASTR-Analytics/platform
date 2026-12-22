// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  affineRect,
  boundsOfPoints,
  getPrimitiveParts,
  reachPastAxes,
  RectCoordsDims,
  translatePrimitive,
  unionRects,
} from "./deps.ts";
import type { DiagramPrimitive, DiagramSide, Primitive, Rect } from "./deps.ts";
import { isSubScene } from "./types.ts";
import type { Scene, SceneElement, SubScene } from "./types.ts";
import { prefixKeys } from "./sub_scenes.ts";

// Keys every element of a diagram's scene by its place there (elementKey), and
// every key inside a sub-scene under the sub-scene's own, so a key is unique
// within one render. An element at opacity 0 is left out, at any depth, so it
// is neither painted nor hit nor overflows, and its rect still holds its place
// in the frame. Nothing is placed: the affine the scene is drawn under is its
// sub-scene's in the figure.
export function lowerScene(scene: Scene): Scene {
  return withoutUndrawn({
    ...scene,
    elements: scene.elements.map((element, n) => {
      const key = elementKey(element, n);
      return isSubScene(element)
        ? { ...element, key, scene: prefixKeys(element.scene, key) }
        : { ...element, key };
    }),
  });
}

// The key lowering gives the `n`th element of a diagram's scene, its type and
// its place: `box-3`, `connector-4`, `region-0`, `text-7`, `custom-2`,
// `figure-5`.
export function elementKey(element: SceneElement, n: number): string {
  return `${keyPrefix(element)}-${n}`;
}

// The element of a diagram's scene moved by (dx, dy), its measured fields with
// it, and a sub-scene by its affine and its hit rect, nothing inside it
// touched.
export function translateElement(
  el: SceneElement,
  dx: number,
  dy: number,
): SceneElement {
  if (!isSubScene(el)) {
    if (!isDiagramPrimitive(el)) {
      throw new Error(
        `Only a diagram's own primitives and its sub-scenes can be moved, and not a "${el.type}"`,
      );
    }
    return translatePrimitive(el, dx, dy);
  }
  const { origin } = el.affine;
  const moved = {
    ...el,
    affine: { ...el.affine, origin: { x: origin.x + dx, y: origin.y + dy } },
  };
  return moved.item === undefined ? moved : {
    ...moved,
    hitBounds: moved.hitBounds.getAdjusted((r) => ({
      x: r.x() + dx,
      y: r.y() + dy,
    })),
  };
}

// The rect an element paints at scale 1, from the scene's origin, worked out
// from its measured fields: a box's rect, and a text's align rect; a
// sub-scene's frame, placed; the points a connector runs through, with all it
// paints, its stroke, its joins, its heads and its label's halo; a bracket's
// rect with its depth on its side, and a panel's, band's or ring's rect, each
// with its label. Any other primitive's is its bounds, which are what it
// paints.
export function elementExtent(element: SceneElement): Rect {
  if (isSubScene(element)) {
    return affineRect(
      element.affine,
      new RectCoordsDims(element.scene.frame),
    ).asObject();
  }
  const holding = (own: Rect, held: "all" | "label") =>
    rectHolding(
      own,
      getPrimitiveParts(element)
        .filter(({ part }) => held === "all" || part === held)
        .map(({ extent }) => extent.asObject()),
    );
  switch (element.type) {
    case "diagram-text":
      return element.alignRcd.asObject();
    case "diagram-connector":
      return holding(boundsOfPoints(element.path.points, 0).asObject(), "all");
    case "diagram-region":
      return element.shape === "bracket"
        ? holding(
          bracketSpan(
            element.rect.asObject(),
            element.side ?? "right",
            element.style.depth ?? 0,
          ),
          "all",
        )
        : holding(element.rect.asObject(), "label");
    default:
      return element.bounds.asObject();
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

const DIAGRAM_KEY_PREFIXES: Readonly<Record<DiagramPrimitive["type"], string>> =
  {
    "diagram-box": "box",
    "diagram-connector": "connector",
    "diagram-region": "region",
    "diagram-text": "text",
  };

function isDiagramPrimitive(p: Primitive): p is DiagramPrimitive {
  return p.type in DIAGRAM_KEY_PREFIXES;
}

function keyPrefix(el: SceneElement): string {
  if (isSubScene(el)) {
    return subSceneKeyPrefix(el);
  }
  return isDiagramPrimitive(el) ? DIAGRAM_KEY_PREFIXES[el.type] : el.type;
}

function subSceneKeyPrefix({ holds, item }: SubScene): string {
  switch (holds) {
    case "figure":
      return "figure";
    case "custom-draw":
      return "custom";
    case undefined:
      throw new Error(
        `A sub-scene in a diagram's scene is keyed by what it holds, and this one does not say: ${
          JSON.stringify({ item })
        }`,
      );
  }
}

function withoutUndrawn(scene: Scene): Scene {
  return {
    ...scene,
    elements: scene.elements.flatMap((el): SceneElement[] => {
      if (el.opacity === 0) {
        return [];
      }
      return [
        isSubScene(el) ? { ...el, scene: withoutUndrawn(el.scene) } : el,
      ];
    }),
  };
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
