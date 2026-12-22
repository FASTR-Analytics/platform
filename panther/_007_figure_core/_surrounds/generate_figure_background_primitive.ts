// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Z_INDEX } from "../deps.ts";
import type { FigureBackgroundPrimitive } from "../deps.ts";
import type { MeasuredSurrounds } from "./measure_surrounds.ts";

// Undefined for a figure with no background colour.
export function generateFigureBackgroundPrimitive(
  ms: MeasuredSurrounds,
): FigureBackgroundPrimitive | undefined {
  const fillColor = ms.s.backgroundColor;
  return fillColor === "none" ? undefined : {
    type: "figure-background",
    key: "background",
    bounds: ms.bounds,
    zIndex: Z_INDEX.BACKGROUND,
    meta: {},
    fillColor,
  };
}
