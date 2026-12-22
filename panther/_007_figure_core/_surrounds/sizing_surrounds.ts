// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { CustomFigureStyle } from "../deps.ts";
import type { RectCoordsDims, RenderContext } from "../deps.ts";
import type { FigureInputsBase } from "../types.ts";
import {
  estimateMinSurroundsWidth,
  measureSurrounds,
} from "./measure_surrounds.ts";
import type {
  MeasuredSurrounds,
  SurroundsMinWidth,
} from "./measure_surrounds.ts";

// The height of the rect a probe lays a figure out in, where only the width is
// given and the height is what it reads.
export const PROBE_HEIGHT = 9999;

// The surrounds a fit search sizes a figure by at one fit scale: its style at
// that scale, its surrounds laid out in it, and their terms of the figure's
// minimum width.
export type SizingSurrounds = {
  customFigureStyle: CustomFigureStyle;
  measuredSurrounds: MeasuredSurrounds;
  surroundsMinWidth: SurroundsMinWidth;
};

// For a figure whose legend is the one its inputs give. A chart's is resolved
// from its data, and comes with its component sizes.
export function sizingSurroundsAt(
  rc: RenderContext,
  bounds: RectCoordsDims,
  inputs: FigureInputsBase,
  fitScale: number,
): SizingSurrounds {
  const { title, subtitle, footnote, legend } = inputs;
  const customFigureStyle = new CustomFigureStyle(
    inputs.style,
    fitScale,
    inputs.autofitSurrounds,
  );
  return {
    customFigureStyle,
    measuredSurrounds: measureSurrounds(
      rc,
      bounds,
      customFigureStyle,
      title,
      subtitle,
      footnote,
      legend,
    ),
    surroundsMinWidth: estimateMinSurroundsWidth(
      rc,
      customFigureStyle,
      title,
      subtitle,
      footnote,
      legend,
    ),
  };
}
