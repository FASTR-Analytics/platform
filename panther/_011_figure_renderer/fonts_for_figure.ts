// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CanvasRenderContext,
  CustomFigureStyle,
  deduplicateFonts,
  type FontInfo,
  REFERENCE_WIDTH_DU,
} from "./deps.ts";
import type { FigureInputs } from "./figure_renderer.ts";
import { measureFigureInFrame } from "./measure_figure_in_frame.ts";

// Stands in for a canvas: a figure asks for the same fonts whatever the widths
// of its texts, so its fonts are known before any of them is loaded.
const APPROXIMATE_TEXT = {
  measureText: (text: string) => ({
    width: text.length * 8,
    fontBoundingBoxAscent: 12,
    fontBoundingBoxDescent: 3,
  }),
};

// Every font a figure draws with. A diagram's build, a figure it embeds and a
// data label name theirs only as they run, so the figure is measured once and
// each font it asks for is noted.
export function getFontsForFigure(inputs: FigureInputs): FontInfo[] {
  const fonts = new CustomFigureStyle(inputs.style).getFontsToRegister();
  const rc = new CanvasRenderContext(
    { ...APPROXIMATE_TEXT } as unknown as CanvasRenderingContext2D,
    () => {
      throw new Error("A measure draws no layer");
    },
  );
  const measureText = rc.mText.bind(rc);
  rc.mText = (text, ti, maxWidth, opts) => {
    fonts.push(ti.font);
    return measureText(text, ti, maxWidth, opts);
  };
  try {
    measureFigureInFrame(rc, REFERENCE_WIDTH_DU, inputs);
  } catch {
    // The caller measures the figure next, and that measure throws the same.
  }
  return deduplicateFonts(fonts);
}
