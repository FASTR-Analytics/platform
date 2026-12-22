// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { computeFloorScale, DEFAULT_MIN_FONT_SIZE_DU } from "./deps.ts";
import type { FigureAutofitOptions } from "./types.ts";

export type ResolvedFigureAutofitOptions = {
  minScale: number;
  maxScale: number;
  minFontSize: number;
};

// shrink-to-fit is the default: undefined / true both enable it. An explicit
// `false` opts out, and the fit search then has one rung, scale 1. It never
// grows (maxScale is clamped to 1).
export function resolveFigureAutofitOptions(
  autofit: boolean | FigureAutofitOptions | undefined,
): ResolvedFigureAutofitOptions {
  if (autofit === false) {
    return {
      minScale: 1,
      maxScale: 1,
      minFontSize: DEFAULT_MIN_FONT_SIZE_DU,
    };
  }
  if (autofit === undefined || autofit === true) {
    return {
      minScale: DEFAULT_FIGURE_MIN_SCALE,
      maxScale: 1.0,
      minFontSize: DEFAULT_MIN_FONT_SIZE_DU,
    };
  }
  return {
    minScale: autofit.minScale ?? DEFAULT_FIGURE_MIN_SCALE,
    maxScale: Math.min(autofit.maxScale ?? 1.0, 1.0),
    minFontSize: autofit.minFontSize ?? DEFAULT_MIN_FONT_SIZE_DU,
  };
}

// Inputs with the font floor of what holds them, a page or a diagram, as their
// autofit's. Inputs whose autofit names its own floor, or is off, keep it, and
// are returned as they are.
export function withFontFloor<
  TInputs extends { autofit?: boolean | FigureAutofitOptions },
>(inputs: TInputs, minFontSize: number): TInputs {
  const { autofit } = inputs;
  if (
    autofit === false ||
    typeof autofit === "object" && autofit.minFontSize !== undefined
  ) {
    return inputs;
  }
  return {
    ...inputs,
    autofit: { ...(typeof autofit === "object" ? autofit : {}), minFontSize },
  };
}

// The scale a figure's minimum height is measured at. No cumulative scale
// enters it: a figure inside a scaled scene is given its rect, never asked for
// its height. A figure that opted out of shrink-to-fit draws at scale 1, so its
// minimum is its legibility floor at scale 1, never its natural height: the
// comfort between the two is space it can give up without overlapping.
export function resolveFigureFloorScale(
  autofit: boolean | FigureAutofitOptions | undefined,
  baseFontSize: number,
): number {
  return computeFloorScale({
    ...resolveFigureAutofitOptions(autofit),
    baseFontSize,
  });
}

const DEFAULT_FIGURE_MIN_SCALE = 0.5;
