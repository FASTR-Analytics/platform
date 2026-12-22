// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getMinimumSpan } from "./_internal/normalize.ts";
import type { LayoutGapColDivider } from "./deps.ts";
import type {
  DividerDragUpdate,
  LayoutNodeId,
  MeasuredColsLayoutNode,
  MeasuredLayoutNode,
} from "./types.ts";

// A column boundary a divider may be dropped on: one that leaves both of its
// neighbours their minimum span. `update` is undefined at the boundary the
// divider is on.
export type DividerSnap = {
  x: number;
  update: DividerDragUpdate | undefined;
};

export function getDividerSnaps<U>(
  mLayout: MeasuredLayoutNode<U>,
  divider: LayoutGapColDivider,
): DividerSnap[] {
  const colsNode = findColsNode(mLayout, divider.colsNodeId);
  const leftNode = colsNode?.children[divider.afterColIndex];
  const rightNode = colsNode?.children[divider.afterColIndex + 1];
  if (!colsNode || !leftNode || !rightNode) {
    return [];
  }
  const leftMinSpan = getMinimumSpan(leftNode);
  const rightMinSpan = getMinimumSpan(rightNode);
  const totalSpans = divider.leftSpan + divider.rightSpan;
  // snapPositions[i] is the boundary between columns i and i + 1, and every
  // minimum span is at least one column, so a snap lies strictly inside the
  // two neighbours' columns.
  return divider.snapPositions.flatMap((x, i): DividerSnap[] => {
    const left = i + 1 - divider.leftStartColumn;
    const right = totalSpans - left;
    if (left < leftMinSpan || right < rightMinSpan) {
      return [];
    }
    const update = left === divider.leftSpan ? undefined : {
      colsNodeId: colsNode.id,
      leftNodeId: leftNode.id,
      rightNodeId: rightNode.id,
      suggestedSpans: { left, right },
      totalSpans,
    };
    return [{ x, update }];
  });
}

export function getNearestDividerSnap(
  snaps: DividerSnap[],
  x: number,
): DividerSnap | undefined {
  return snaps.reduce<DividerSnap | undefined>(
    (nearest, snap) =>
      nearest === undefined || Math.abs(x - snap.x) < Math.abs(x - nearest.x)
        ? snap
        : nearest,
    undefined,
  );
}

function findColsNode<U>(
  node: MeasuredLayoutNode<U>,
  id: LayoutNodeId,
): MeasuredColsLayoutNode<U> | undefined {
  if (node.type === "cols" && node.id === id) {
    return node;
  }
  if (node.type === "item") {
    return undefined;
  }
  for (const child of node.children) {
    const found = findColsNode(child, id);
    if (found) {
      return found;
    }
  }
  return undefined;
}
