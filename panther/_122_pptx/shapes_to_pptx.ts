// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getColor } from "./deps.ts";
import type { LineStyle, Pt, RectCoordsDims, RectStyle } from "./deps.ts";
import type { PptxSlide } from "./types.ts";
import {
  pixelsToInches,
  pixelsToPoints,
  pptxColor,
  rcdToSlidePosition,
} from "./pptx_units.ts";

// The outline is left out where the rect has none, because pptxgenjs writes a
// `line` of width 0 as one of 1 pt, and dark grey where it has no colour.
export function addRectToSlide(
  slide: PptxSlide,
  rcd: RectCoordsDims,
  { fillColor, strokeColor, strokeWidth, rectRadius }: RectStyle,
): void {
  const fill = getColor(fillColor);
  const rounded = rectRadius !== undefined && rectRadius > 0;
  slide.addShape(rounded ? "roundRect" : "rect", {
    ...rcdToSlidePosition(rcd),
    ...(rounded ? { rectRadius: pixelsToInches(rectRadius) } : {}),
    ...(fill === "transparent" ? {} : { fill: pptxColor(fill) }),
    ...(strokeColor && strokeWidth
      ? {
        line: {
          ...pptxColor(getColor(strokeColor)),
          width: pixelsToPoints(strokeWidth),
        },
      }
      : {}),
  });
}

export function addLineToSlide(
  slide: PptxSlide,
  [from, to]: readonly [Pt, Pt],
  { strokeColor, strokeWidth, lineDash }: LineStyle,
): void {
  slide.addShape("line", {
    x: pixelsToInches(from.x),
    y: pixelsToInches(from.y),
    w: pixelsToInches(to.x - from.x),
    h: pixelsToInches(to.y - from.y),
    line: {
      ...pptxColor(getColor(strokeColor)),
      width: pixelsToPoints(strokeWidth),
      ...(lineDash === "dashed" ? { dashType: "dash" } : {}),
    },
  });
}
