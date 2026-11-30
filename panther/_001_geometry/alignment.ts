// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "./deps.ts";

export type AlignH = "left" | "center" | "right";
export type AlignV = "top" | "middle" | "bottom";

export function getAlignedX(x: number, w: number, alignH: AlignH): number {
  switch (alignH) {
    case "left":
      return x;
    case "center":
      return x + w / 2;
    case "right":
      return x + w;
    default:
      return assertNever(alignH);
  }
}

export function getAlignedY(y: number, h: number, alignV: AlignV): number {
  switch (alignV) {
    case "top":
      return y;
    case "middle":
      return y + h / 2;
    case "bottom":
      return y + h;
    default:
      return assertNever(alignV);
  }
}
