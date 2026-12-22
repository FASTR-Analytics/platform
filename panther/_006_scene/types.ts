// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { computeItemKey } from "./deps.ts";
import type {
  Affine,
  Primitive,
  PrimitiveItem,
  Rect,
  RectCoordsDims,
  RenderContext,
} from "./deps.ts";

// A figure's scene is in the figure's DU, the corner of the bounds it is
// measured in at the origin, and holds its background, its body sub-scene and
// its figure texts. The body sub-scene holds its body, its legend and its
// annotation rects, as they are painted. A diagram's body is the diagram's own
// scene as a sub-scene, whose affine applies the figure's shrink factor. That
// scene is in the DU of its frame, at scale 1, and its elements are diagram
// primitives, each of which carries what it is measured from, its style
// resolved from the merged style at scale 1, and what its measure worked out
// from that at build, and a sub-scene for each figure it embeds and each custom
// draw. A box's stroke is inset by half its width within its bounds, as a
// vizgraph node's is.

// Draws an element in DU into its rect, whose corner is the origin.
export type CustomDraw = (
  rc: RenderContext,
  rect: RectCoordsDims,
) => Primitive[];

// A scene placed in its parent by an affine, at one z and in one opacity
// group there. It has an item, a part and a hit rect, in the parent's DU,
// exactly when it stands for a thing: a hit rect may be other than its frame,
// so it is never read off the frame. One that is an element of a diagram says
// what it holds, which lowering keys it by; one a figure is made of says
// nothing and has no key.
export type SubScene =
  & {
    kind: "sub-scene";
    key?: string;
    holds?: "figure" | "custom-draw";
    scene: Scene;
    affine: Affine;
    zIndex?: number;
    opacity?: number;
  }
  & (
    | { item: PrimitiveItem; part: "body"; hitBounds: RectCoordsDims }
    | { item?: never; part?: never; hitBounds?: never }
  );

export type SceneElement = Primitive | SubScene;

// Elements are in DU, in emitted order: the paint order within one z. The
// frame is the rect of the scene's DU that is drawn, its corner where content
// reaches left of or above the origin.
export type Scene = {
  frame: Rect;
  elements: SceneElement[];
};

// A scene and the affine that places it in a parent.
export type PlacedScene = { scene: Scene; affine: Affine };

export function isSubScene(el: SceneElement): el is SubScene {
  return "kind" in el && el.kind === "sub-scene";
}

// The key two elements of one identity share: their item and the part their
// type is, a sub-scene's being its body. An element with no item, or with no
// part, has none.
export function elementIdentityKey(el: SceneElement): string | undefined {
  return el.item === undefined || el.part === undefined
    ? undefined
    : `${el.part} ${computeItemKey(el.item)}`;
}
