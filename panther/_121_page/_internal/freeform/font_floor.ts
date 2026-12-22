// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  FigureRenderer,
  type LayoutNode,
  MarkdownRenderer,
  withFontFloor,
} from "../../deps.ts";
import type { PageContentItem } from "../../types.ts";

// An image and a spacer have no text to hold to a floor.
export function withContentItemFontFloor(
  item: PageContentItem,
  minFontSize: number,
): PageContentItem {
  return MarkdownRenderer.isType(item) || FigureRenderer.isType(item)
    ? withFontFloor(item, minFontSize)
    : item;
}

export function withPageFontFloor(
  node: LayoutNode<PageContentItem>,
  minFontSize: number,
): LayoutNode<PageContentItem> {
  return node.type === "item"
    ? { ...node, data: withContentItemFontFloor(node.data, minFontSize) }
    : {
      ...node,
      children: node.children.map((child) =>
        withPageFontFloor(child, minFontSize)
      ),
    };
}
