// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { SurroundsPrimitive } from "../deps.ts";
import { generateFigureTextPrimitives } from "./generate_figure_text_primitives.ts";
import { generateSurroundsLegendPrimitive } from "./generate_surrounds_legend_primitive.ts";
import type { MeasuredSurrounds } from "./measure_surrounds.ts";

////////////////////////////////////////////////////////////////////////////////
//                                                                            //
//    Surrounds Primitives Generation                                        //
//                                                                            //
////////////////////////////////////////////////////////////////////////////////

export function generateSurroundsPrimitives(
  mSurrounds: MeasuredSurrounds,
): SurroundsPrimitive[] {
  const legendPrimitive = generateSurroundsLegendPrimitive(mSurrounds);
  return [
    ...generateFigureTextPrimitives(mSurrounds),
    ...(legendPrimitive === undefined ? [] : [legendPrimitive]),
  ];
}
