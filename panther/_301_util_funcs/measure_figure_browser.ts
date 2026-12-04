// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomFigureStyle,
  type FigureFrame,
  type FigureInputs,
  loadFontsWithTimeout,
  type MeasuredFigure,
  measureFigureInFrame,
  REFERENCE_WIDTH_DU,
  runWithDarkKeyColors,
} from "./deps.ts";
import { createCanvasRenderContextBrowser } from "./create_canvas_render_context_browser.ts";

export async function measureFigureInFrameBrowser(
  inputs: FigureInputs,
  scheme: "light" | "dark",
  frame: FigureFrame = { frameWidthDu: REFERENCE_WIDTH_DU },
): Promise<MeasuredFigure> {
  await loadFontsWithTimeout(
    new CustomFigureStyle(inputs.style).getFontsToRegister(),
  );
  const rc = createCanvasRenderContextBrowser();
  const measure = () =>
    measureFigureInFrame(rc, frame.frameWidthDu, inputs, frame.frameHeightDu);
  return scheme === "dark" ? runWithDarkKeyColors(measure) : measure();
}
