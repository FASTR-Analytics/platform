// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  assertNever,
  contentItemTarget,
  getContentItemId,
  getDividerSnaps,
  getHitTarget,
  getNearestDividerSnap,
  RectCoordsDims,
} from "../deps.ts";
import type {
  Hit,
  LayoutGapColDivider,
  MeasuredPage,
  PageEdit,
  Pt,
} from "../deps.ts";
import type { CanvasSurface } from "./canvas_surface.tsx";
import { paintDivider, paintRect } from "./edit_overlay.ts";
import type { Drag, Gesture } from "./editing_layer.tsx";

export type PageGesturesConfig = {
  surface: () => CanvasSurface<MeasuredPage>;
  onEdit: (edit: PageEdit) => void;
};

// A divider is dragged to another column boundary, and a content item over
// another, to change places with it.
export function getPageGesture(
  hit: Hit,
  config: PageGesturesConfig,
): Gesture | undefined {
  switch (hit.kind) {
    case "divider":
      return getDividerDrag(hit.divider, config);
    case "item": {
      const nodeId = getContentItemId(hit);
      return nodeId === undefined ? undefined : getItemSwap(nodeId, config);
    }
    default:
      return assertNever(hit);
  }
}

// How far the pointer moves before a press on an item is a drag, and before a
// divider's release is a drop.
const DRAG_THRESHOLD_DU = 5;

const DRAGGED_LINE_PX = 2;
const DROP_FILL_OPACITY = 0.15;
const GHOST_FILL_OPACITY = 0.1;
const GHOST_LINE_PX = 1;
const GHOST_LINE_OPACITY = 0.5;

function getDividerDrag(
  divider: LayoutGapColDivider,
  { surface, onEdit }: PageGesturesConfig,
): Gesture {
  const cursor = "col-resize";
  return {
    cursor,
    hold: () => {
      const mPage = surface().shown()?.measured;
      const snaps = mPage?.type === "freeform"
        ? getDividerSnaps(mPage.mLayout, divider)
        : [];
      const { line } = divider;
      const nearestSnap = ({ from, to }: Drag) =>
        getNearestDividerSnap(snaps, line.x + to.x - from.x);
      return {
        cursor,
        drags: () => true,
        paint: (brush, drag) =>
          paintDivider(
            brush,
            { ...line, x: nearestSnap(drag)?.x ?? line.x },
            { color: brush.tokens.primary, widthPx: DRAGGED_LINE_PX },
          ),
        drop: (drag) => {
          const update = isPastThreshold(drag.from.x, drag.to.x)
            ? nearestSnap(drag)?.update
            : undefined;
          if (update !== undefined) {
            onEdit({ kind: "divider", update });
          }
        },
      };
    },
  };
}

function getItemSwap(
  sourceNodeId: string,
  { surface, onEdit }: PageGesturesConfig,
): Gesture {
  // The page can change while the item is held, so it is found again in the page
  // shown, which may hold it no more.
  const sourceRcd = () => {
    const index = surface().hitIndex();
    const { item, part } = contentItemTarget(sourceNodeId);
    return index && getHitTarget(index, item, part)?.hitBounds;
  };
  // The content item that a drop on a hit changes places with.
  const otherNodeId = (over: Hit | undefined): string | undefined => {
    const nodeId = over?.kind === "item" ? getContentItemId(over) : undefined;
    return nodeId === sourceNodeId ? undefined : nodeId;
  };
  return {
    cursor: "grab",
    hold: () => ({
      cursor: "grabbing",
      drags: (from: Pt, to: Pt) =>
        isPastThreshold(from.x, to.x) || isPastThreshold(from.y, to.y),
      paint: (brush, { from, to, over }) => {
        const rcd = sourceRcd();
        if (rcd === undefined) {
          return;
        }
        const color = brush.tokens.primary;
        paintRect(brush, rcd, {
          line: { color, widthPx: DRAGGED_LINE_PX, isDashed: true },
        });
        if (over !== undefined && otherNodeId(over) !== undefined) {
          paintRect(brush, over.hitBounds, {
            fill: { color, opacity: DROP_FILL_OPACITY },
            line: { color, widthPx: DRAGGED_LINE_PX },
          });
        }
        const ghost = new RectCoordsDims([
          rcd.x() + to.x - from.x,
          rcd.y() + to.y - from.y,
          rcd.w(),
          rcd.h(),
        ]);
        paintRect(brush, ghost, {
          fill: { color, opacity: GHOST_FILL_OPACITY },
          line: { color, widthPx: GHOST_LINE_PX, opacity: GHOST_LINE_OPACITY },
        });
      },
      drop: ({ over }) => {
        const targetNodeId = otherNodeId(over);
        if (targetNodeId !== undefined && sourceRcd() !== undefined) {
          onEdit({ kind: "swap", update: { sourceNodeId, targetNodeId } });
        }
      },
    }),
  };
}

function isPastThreshold(from: number, to: number): boolean {
  return Math.abs(to - from) > DRAG_THRESHOLD_DU;
}
