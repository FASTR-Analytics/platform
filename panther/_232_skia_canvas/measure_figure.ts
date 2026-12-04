// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomFigureStyle,
  type FigureFrame,
  type FigureInputs,
  type MeasuredFigure,
  measureFigureInFrame,
  REFERENCE_WIDTH_DU,
  runWithDarkKeyColors,
} from "./deps.ts";
import { registerFontsWithSkiaIfNeeded } from "./register_font.ts";
import { createCanvasRenderContext } from "./utils.ts";

export async function measureFigureInFrameDeno(
  inputs: FigureInputs,
  scheme: "light" | "dark",
  frame: FigureFrame = { frameWidthDu: REFERENCE_WIDTH_DU },
): Promise<MeasuredFigure> {
  await registerFontsWithSkiaIfNeeded(
    new CustomFigureStyle(inputs.style).getFontsToRegister(),
  );
  const { rc } = createCanvasRenderContext(frame.frameWidthDu, 1);
  const measure = () =>
    measureFigureInFrame(rc, frame.frameWidthDu, inputs, frame.frameHeightDu);
  return scheme === "dark" ? runWithDarkKeyColors(measure) : measure();
}
