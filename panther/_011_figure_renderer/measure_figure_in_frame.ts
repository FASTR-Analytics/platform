// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { RectCoordsDims, type RenderContext } from "./deps.ts";
import {
  type FigureInputs,
  FigureRenderer,
  type MeasuredFigure,
} from "./figure_renderer.ts";

export function measureFigureInFrame(
  rc: RenderContext,
  frameWidthDu: number,
  inputs: FigureInputs,
  frameHeightDu?: number,
): MeasuredFigure {
  const heightDu = frameHeightDu ??
    FigureRenderer.getIdealHeight(rc, frameWidthDu, inputs).idealH;
  return FigureRenderer.measure(
    rc,
    new RectCoordsDims([0, 0, frameWidthDu, heightDu]),
    inputs,
  );
}
