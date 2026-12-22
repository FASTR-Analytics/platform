// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { buildItem, RectCoordsDims, Z_INDEX } from "../deps.ts";
import type {
  CustomDraw,
  Primitive,
  PrimitiveItem,
  RenderContext,
  SubScene,
} from "../deps.ts";

type PlaceOptions = {
  item?: PrimitiveItem;
  zIndex?: number;
  opacity?: number;
};

// An element of a diagram that has a scene of its own, placed at its rect: the
// scene's frame is the rect's size from the origin, so the element's extent is
// its rect whatever the scene holds.
export function elementSubScene(
  rect: RectCoordsDims,
  holds: NonNullable<SubScene["holds"]>,
  elements: Primitive[],
  o: PlaceOptions,
): SubScene {
  const item = o.item && buildItem(Object.entries(o.item));
  const placed: SubScene = {
    kind: "sub-scene",
    holds,
    scene: {
      frame: { x: 0, y: 0, w: rect.w(), h: rect.h() },
      elements,
    },
    affine: { sf: 1, origin: { x: rect.x(), y: rect.y() } },
    zIndex: o.zIndex ?? Z_INDEX.DIAGRAM_ELEMENT,
    opacity: o.opacity,
  };
  return item === undefined
    ? placed
    : { ...placed, item, part: "body", hitBounds: rect };
}

// An element an author draws: the draw is called here, at build, so it draws in
// DU, and the affines above its sub-scene scale what it draws.
export function customDrawSubScene(
  rc: RenderContext,
  rect: RectCoordsDims,
  draw: CustomDraw,
  o: PlaceOptions,
): SubScene {
  const ownRect = new RectCoordsDims({ x: 0, y: 0, w: rect.w(), h: rect.h() });
  return elementSubScene(rect, "custom-draw", draw(rc, ownRect), o);
}
