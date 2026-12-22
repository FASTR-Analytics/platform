// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isSubScene, LAYOUT_NODE_ITEM_KEY } from "./deps.ts";
import type { PlacedScene } from "./deps.ts";
import type { MeasuredPage } from "./types.ts";

// A content item's scene, with the affine that places it in the page scene's
// DU. Undefined where the page has no item of that id.
export function getContentItemScene(
  mPage: MeasuredPage,
  nodeId: string,
): PlacedScene | undefined {
  const sub = mPage.scene.elements.filter(isSubScene).find((el) =>
    el.item?.[LAYOUT_NODE_ITEM_KEY] === nodeId
  );
  return sub && { scene: sub.scene, affine: sub.affine };
}
