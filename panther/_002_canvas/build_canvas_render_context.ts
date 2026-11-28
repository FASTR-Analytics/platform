// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CanvasRenderContext,
  type CreateCanvas,
} from "./canvas_render_context.ts";
import type { RectCoordsDims } from "./deps.ts";

export function buildCanvasRenderContext(
  createCanvas: CreateCanvas,
  frame: RectCoordsDims,
  devicePxPerDu: number,
): { canvas: HTMLCanvasElement; rc: CanvasRenderContext } {
  const canvas = createCanvas(
    Math.round(frame.w() * devicePxPerDu),
    Math.round(frame.h() * devicePxPerDu),
  );
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("The canvas has no 2D context");
  }
  ctx.setTransform(
    devicePxPerDu,
    0,
    0,
    devicePxPerDu,
    -frame.x() * devicePxPerDu,
    -frame.y() * devicePxPerDu,
  );
  return { canvas, rc: new CanvasRenderContext(ctx, createCanvas) };
}
