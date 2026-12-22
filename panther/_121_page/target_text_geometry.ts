// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getContentItemScene } from "./content_items.ts";
import {
  isSameItemTarget,
  isSubScene,
  measureMarkdownTextGeometry,
  measurePlainTextGeometry,
} from "./deps.ts";
import type {
  Hittable,
  ItemTarget,
  LayoutNodeId,
  PageTextPrimitive,
  RenderContext,
  SceneElement,
  TextGeometry,
} from "./deps.ts";
import { getContentItemId } from "./page_targets.ts";
import type { MeasuredPage } from "./types.ts";

// The geometry of the text a page draws for a target, in the page scene's DU.
// `source` is what a page text was measured from, which its primitive does not
// hold; a markdown's measure holds its own. Undefined where the page draws no
// text for the target.
export function measureTargetTextGeometry(
  rc: RenderContext,
  mPage: MeasuredPage,
  target: ItemTarget,
  source: string,
): TextGeometry | undefined {
  const nodeId = getContentItemId(target);
  if (nodeId !== undefined) {
    return measureMarkdownItem(rc, mPage, nodeId);
  }
  const text = mPage.scene.elements.filter(isDrawnPageText).find((el) =>
    isSameItemTarget(el, target)
  );
  return text && measurePlainTextGeometry(rc, text, source);
}

function measureMarkdownItem(
  rc: RenderContext,
  mPage: MeasuredPage,
  nodeId: LayoutNodeId,
): TextGeometry | undefined {
  const mItem = mPage.type === "freeform"
    ? mPage.mItems.get(nodeId)
    : undefined;
  const placed = getContentItemScene(mPage, nodeId);
  return mItem?.type === "markdown" && placed !== undefined
    ? measureMarkdownTextGeometry(rc, mItem.mMarkdown, placed.affine)
    : undefined;
}

// The watermark has no part.
function isDrawnPageText(
  el: SceneElement,
): el is PageTextPrimitive & Hittable<"label"> {
  return !isSubScene(el) && el.type === "page-text" && el.part !== undefined;
}
