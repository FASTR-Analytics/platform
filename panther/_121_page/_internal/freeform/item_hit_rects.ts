// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MeasuredColsLayoutNode,
  MeasuredItemLayoutNode,
  MeasuredLayoutNode,
  RectCoordsDims,
} from "../../deps.ts";

export type ItemWithHitRect<U> = {
  node: MeasuredItemLayoutNode<U>;
  hitBounds: RectCoordsDims;
};

// Each item of a layout in pre-order, with the rect it is hit at: its own,
// stretched to its cols node's height where it is a direct child of one, so the
// room beneath a column's item is the item's.
export function getItemsWithHitRects<U>(
  node: MeasuredLayoutNode<U>,
  parent?: MeasuredColsLayoutNode<U>,
): ItemWithHitRect<U>[] {
  if (node.type === "item") {
    return [{
      node,
      hitBounds: parent === undefined
        ? node.rcd
        : node.rcd.getAdjusted({ h: parent.rcd.h() }),
    }];
  }
  return node.children.flatMap((child: MeasuredLayoutNode<U>) =>
    getItemsWithHitRects(child, node.type === "cols" ? node : undefined)
  );
}
