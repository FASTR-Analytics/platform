// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RenderContext } from "../deps.ts";
import type { MeasuredSurrounds } from "./measure_surrounds.ts";

export function renderFigureBackground(
  rc: RenderContext,
  measuredSurrounds: MeasuredSurrounds,
): void {
  if (measuredSurrounds.s.backgroundColor !== "none") {
    rc.rRect(measuredSurrounds.bounds, {
      fillColor: measuredSurrounds.s.backgroundColor,
    });
  }
}
