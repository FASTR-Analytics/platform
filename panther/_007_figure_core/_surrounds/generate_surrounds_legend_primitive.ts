// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { assertNever } from "../deps.ts";
import type { SurroundsPrimitive } from "../deps.ts";
import { generateLegendPrimitive } from "../_legend/generate_legend_primitive.ts";
import { generateScaleLegendPrimitive } from "../_legend/generate_scale_legend_primitive.ts";
import type { MeasuredSurrounds } from "./measure_surrounds.ts";

// The legend where the surrounds place it, in the figure's DU. Undefined for a
// figure with no legend, or whose style draws none.
export function generateSurroundsLegendPrimitive(
  { legend, s }: MeasuredSurrounds,
): SurroundsPrimitive | undefined {
  if (legend === undefined) {
    return undefined;
  }
  switch (legend.type) {
    case "entries":
      return s.legend.legendNoRender ? undefined : generateLegendPrimitive(
        legend.rcd.topLeftCoords(),
        legend.mLegend,
        legend.seriesDimension,
      );
    case "scale":
      return generateScaleLegendPrimitive(
        legend.rcd.topLeftCoords(),
        legend.mScaleLegend,
      );
    default:
      return assertNever(legend);
  }
}
