// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCanvasRenderContext,
  type FigureInputs,
  FigureRenderer,
  getExportDevicePxPerDu,
  type MeasuredFigure,
  measureFigureInFrame,
  RectCoordsDims,
  REFERENCE_WIDTH_DU,
} from "./deps.ts";
import {
  createCanvasBrowser,
  createCanvasRenderContextBrowser,
} from "./create_canvas_render_context_browser.ts";

// Browser figure export. A file always renders the canonical REFERENCE_WIDTH_DU
// frame; `outputWidthPx` is the file's pixel width (the supersample). Layout is
// independent of it. `outputHeightPx` is optional — otherwise the figure's
// ideal height in the reference frame is used. The background is the figure's
// own `surrounds.backgroundColor` (transparent by default); set it on the
// figure inputs to export white, exactly like on-screen and PDF rendering.
export function getFigureAsCanvas(
  figureInputs: FigureInputs,
  outputWidthPx: number,
  outputHeightPx?: number,
): { canvas: HTMLCanvasElement; measured: MeasuredFigure } {
  const devicePxPerDu = getExportDevicePxPerDu(outputWidthPx);
  const measured = measureFigureInFrame(
    createCanvasRenderContextBrowser(),
    REFERENCE_WIDTH_DU,
    figureInputs,
    outputHeightPx === undefined ? undefined : outputHeightPx / devicePxPerDu,
  );
  const { canvas, rc } = buildCanvasRenderContext(
    createCanvasBrowser,
    new RectCoordsDims([0, 0, REFERENCE_WIDTH_DU, measured.bounds.h()]),
    devicePxPerDu,
  );
  FigureRenderer.render(rc, measured);
  return { canvas, measured };
}

export function getFigureAsBase64(
  figureInputs: FigureInputs,
  outputWidthPx: number,
  outputHeightPx?: number,
): { dataUrl: string; measured: MeasuredFigure } {
  const { canvas, measured } = getFigureAsCanvas(
    figureInputs,
    outputWidthPx,
    outputHeightPx,
  );
  return { dataUrl: canvas.toDataURL("image/png"), measured };
}

export function getFigureAsDataUrlBrowser(
  figureInputs: FigureInputs,
  outputWidthPx: number,
): Promise<
  { dataUrl: string; width: number; height: number; measured: MeasuredFigure }
> {
  const { canvas, measured } = getFigureAsCanvas(figureInputs, outputWidthPx);
  return Promise.resolve({
    dataUrl: canvas.toDataURL("image/png"),
    width: canvas.width,
    height: canvas.height,
    measured,
  });
}
