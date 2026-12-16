// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { computeItemKey } from "./deps.ts";
import type {
  DiagramPrimitive,
  FigureOverflowCause,
  Primitive,
  PrimitiveItem,
  PrimitivePart,
  Rect,
  RectCoordsDims,
  RenderContext,
} from "./deps.ts";

// Every size on an element is in the DU of the scene's frame, at scale 1;
// lowering applies the figure's shrink factor. A diagram element is a diagram
// primitive: it carries what it is measured from, its style resolved from the
// merged style at scale 1, and what its measure worked out from that at
// build, so lowering reads no style and measures nothing. A box's stroke is
// inset by half its width within its bounds, as a vizgraph node's is.

// Draws into a rect in placed coordinates, at the figure's shrink factor.
export type CustomDraw = (
  rc: RenderContext,
  rect: RectCoordsDims,
  sf: number,
) => CustomDrawing;

// What a custom draw paints, and the overflow causes of what it measured to
// paint it, as a figure it embeds names its own against the rect it is given.
// The scene names each as an "element" cause under the element's key, and,
// for an element that returned one, no part of its primitives drawn past the
// scene's rect, which would state the same misfit again.
export type CustomDrawing = {
  primitives: Primitive[];
  overflowCauses: FigureOverflowCause[];
};

// Held as its draw: the draw returns primitives in placed coordinates, so it
// is called where the scene is placed. Its key is empty in a scene, as a
// primitive's is, and lowering gives it its place in the scene, under which
// its draw's primitives are keyed. `opacity` is a group alpha: the draw's
// primitives composite over what is beneath them as one layer where the
// surface can (DOC_SCENE.md "Opacity").
export type CustomElement = {
  kind: "custom";
  key: string;
  item?: PrimitiveItem;
  rect: RectCoordsDims;
  zIndex?: number;
  opacity?: number;
  draw: CustomDraw;
};

export type SceneElement = DiagramPrimitive | CustomElement;

export function isCustomElement(el: SceneElement): el is CustomElement {
  return "kind" in el && el.kind === "custom";
}

// The key two elements of one identity share: their item and the part their
// type is, a custom element's being its body. An element with no item has
// none.
export function elementIdentityKey(el: SceneElement): string | undefined {
  if (el.item === undefined) {
    return undefined;
  }
  const part: PrimitivePart = isCustomElement(el) ? "body" : el.part;
  return `${part} ${computeItemKey(el.item)}`;
}

// Elements are in DU, in emitted order: the paint order within one z. The
// frame is the rect of the scene's DU that is drawn, its corner where content
// reaches left of or above the origin.
export type Scene = {
  frame: Rect;
  elements: SceneElement[];
};
