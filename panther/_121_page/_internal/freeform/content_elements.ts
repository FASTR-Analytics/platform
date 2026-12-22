// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  affineRect,
  assertNever,
  LAYOUT_NODE_ITEM_KEY,
  prefixKeys,
  withPaintedBounds,
} from "../../deps.ts";
import type {
  Affine,
  ContentItemBackgroundPrimitive,
  LayoutNodeId,
  MeasuredItemLayoutNode,
  MeasuredLayoutNode,
  RectCoordsDims,
  Scene,
  SceneElement,
  SubScene,
} from "../../deps.ts";
import type { MeasuredPageContentItem, PageContentItem } from "../../types.ts";
import { getItemsWithHitRects } from "./item_hit_rects.ts";
import { getItemFrame } from "./item_measurer.ts";

// Each content item's background, where its style has one, then its sub-scene,
// in the layout's pre-order. `intoScene` maps the layout's DU into the page
// scene's.
export function buildContentElements(
  mLayout: MeasuredLayoutNode<PageContentItem>,
  mItems: ReadonlyMap<LayoutNodeId, MeasuredPageContentItem>,
  intoScene: Affine,
): SceneElement[] {
  return getItemsWithHitRects(mLayout).flatMap(({ node, hitBounds }) => [
    ...contentItemBackgrounds(node, intoScene),
    contentItemSubScene(node, mItems.get(node.id), hitBounds, intoScene),
  ]);
}

function contentItemBackgrounds(
  { id, styleRcd, resolvedStyle }: MeasuredItemLayoutNode<PageContentItem>,
  intoScene: Affine,
): ContentItemBackgroundPrimitive[] {
  const { backgroundColor, borderColor, borderWidth, rectRadius } =
    resolvedStyle;
  const hasBackground = backgroundColor !== "none";
  const hasBorder = borderColor !== "none" && borderWidth > 0;
  return hasBackground || hasBorder
    ? [
      withPaintedBounds({
        type: "content-item-background",
        key: `item-background:${id}`,
        item: { [LAYOUT_NODE_ITEM_KEY]: id },
        rcd: affineRect(intoScene, styleRcd),
        style: {
          fillColor: hasBackground ? backgroundColor : "transparent",
          ...(hasBorder
            ? { strokeColor: borderColor, strokeWidth: borderWidth }
            : {}),
          rectRadius,
        },
      }),
    ]
    : [];
}

// Clipped always, not where a measure says the item reaches past its rect, so
// that nothing an item paints, a word wider than its column or a figure's ink
// past its rect, ever draws over the item beside it.
function contentItemSubScene(
  { id, contentRcd }: MeasuredItemLayoutNode<PageContentItem>,
  mItem: MeasuredPageContentItem | undefined,
  hitBounds: RectCoordsDims,
  intoScene: Affine,
): SubScene {
  const key = `item:${id}`;
  const placed = affineRect(intoScene, contentRcd);
  return {
    kind: "sub-scene",
    key,
    item: { [LAYOUT_NODE_ITEM_KEY]: id },
    part: "body",
    hitBounds: affineRect(intoScene, hitBounds),
    scene: prefixKeys(contentItemScene(mItem, contentRcd), key),
    affine: { sf: 1, origin: { x: placed.x(), y: placed.y() } },
    clip: true,
  };
}

// A spacer has no measure and draws nothing, and is hit, so its scene is empty.
function contentItemScene(
  mItem: MeasuredPageContentItem | undefined,
  contentRcd: RectCoordsDims,
): Scene {
  const frame = getItemFrame(contentRcd).asObject();
  switch (mItem?.type) {
    case undefined:
      return { frame, elements: [] };
    case "markdown":
      return mItem.mMarkdown.scene;
    case "figure":
      return mItem.mFigure.scene;
    case "image":
      return {
        frame,
        elements: [
          withPaintedBounds({
            type: "page-image",
            key: "image",
            image: mItem.mImage.inputs.image,
            rcd: mItem.mImage.bounds,
            sourceRcd: mItem.mImage.sourceRcd,
          }),
        ],
      };
    default:
      return assertNever(mItem);
  }
}
