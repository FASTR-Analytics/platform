// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { measureDiagramBox, RectCoordsDims } from "../deps.ts";
import type { NodeMeasurer, RenderContext } from "../deps.ts";
import type { DiagramCustomNode } from "../types.ts";
import type { ResolvedDiagramNode } from "./resolve.ts";

// A node's outer box at a width, at scale 1: its content wrapped at the width
// less its padding and border, the text capped at `maxTextW`, and as wide as
// its widest text or badge plus them, so at Infinity it is the node's natural
// width and at 0 its floor width. A claiming `customNode.measure` is the
// measurer for its node verbatim.
export function createNodeMeasurer(
  rc: RenderContext,
  nodes: Map<string, ResolvedDiagramNode<unknown>>,
  customNode: DiagramCustomNode<unknown> | undefined,
  maxTextW: number,
): NodeMeasurer {
  return (nodeId, maxWidth) => {
    const node = nodes.get(nodeId)!;
    if (node.claimed) {
      return customNode!.measure(rc, node.info, maxWidth)!;
    }
    const padX = node.style.padding.totalPx();
    const border = node.style.strokeWidth;
    const innerW = Math.max(0, Math.min(maxWidth - padX - border, maxTextW));
    const box = measureDiagramBox(rc, {
      bounds: new RectCoordsDims({
        x: 0,
        y: 0,
        w: innerW + padX + border,
        h: 0,
      }),
      content: node.content,
      style: node.style,
    });
    const textW = Math.max(
      ...box.texts.map((t) => t.mText.dims.w()),
      ...box.badges.map((b) => b.rcd.w()),
    );
    return {
      w: textW + padX + border,
      h: box.contentH + node.style.padding.totalPy() + border,
    };
  };
}
