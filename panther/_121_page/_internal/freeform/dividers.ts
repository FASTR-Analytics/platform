// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { applyAffine } from "../../deps.ts";
import type { Affine, LayoutGap, LayoutGapColDivider } from "../../deps.ts";

// The dividers among a layout's gaps, every x and y of them in the page
// scene's DU. `intoScene` maps the layout's DU into it.
export function buildDividers(
  gaps: LayoutGap[],
  intoScene: Affine,
): LayoutGapColDivider[] {
  const x = (at: number) => applyAffine(intoScene, { x: at, y: 0 }).x;
  const y = (at: number) => applyAffine(intoScene, { x: 0, y: at }).y;
  return gaps.flatMap((gap) =>
    gap.type === "col-divider"
      ? [{
        ...gap,
        line: { x: x(gap.line.x), y1: y(gap.line.y1), y2: y(gap.line.y2) },
        snapPositions: gap.snapPositions.map(x),
      }]
      : []
  );
}
