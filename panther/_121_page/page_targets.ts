// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { isPageTextId, LAYOUT_NODE_ITEM_KEY, PAGE_ITEM_KEY } from "./deps.ts";
import type { ItemTarget, LayoutNodeId, PageTextId } from "./deps.ts";

export function pageTextTarget(id: PageTextId): ItemTarget {
  return { item: { [PAGE_ITEM_KEY]: id }, part: "label" };
}

export function contentItemTarget(nodeId: LayoutNodeId): ItemTarget {
  return { item: { [LAYOUT_NODE_ITEM_KEY]: nodeId }, part: "body" };
}

export function getPageTextId(
  { item, part }: ItemTarget,
): PageTextId | undefined {
  const id: string | undefined = item[PAGE_ITEM_KEY];
  return part === "label" && isPageTextId(id) ? id : undefined;
}

export function getContentItemId(
  { item, part }: ItemTarget,
): LayoutNodeId | undefined {
  return part === "body" ? item[LAYOUT_NODE_ITEM_KEY] : undefined;
}
