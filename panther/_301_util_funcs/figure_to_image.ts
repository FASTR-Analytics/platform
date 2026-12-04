// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CanvasRenderContext,
  type FigureInputs,
  FigureRenderer,
  getExportDevicePxPerDu,
  type MeasuredFigure,
  measureFigureInFrame,
  REFERENCE_WIDTH_DU,
} from "./deps.ts";
import { createCanvasBrowser } from "./create_canvas_render_context_browser.ts";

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
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create canvas context");
  }

  const rc = new CanvasRenderContext(ctx, createCanvasBrowser);
  const devicePxPerDu = getExportDevicePxPerDu(outputWidthPx);

  const measured = measureFigureInFrame(
    rc,
    REFERENCE_WIDTH_DU,
    figureInputs,
    outputHeightPx === undefined ? undefined : outputHeightPx / devicePxPerDu,
  );

  canvas.width = Math.round(REFERENCE_WIDTH_DU * devicePxPerDu); // === outputWidthPx
  canvas.height = Math.round(measured.bounds.h() * devicePxPerDu);

  // Supersample: draw the DU-space picture into the device-pixel backing buffer.
  // No background fill — the figure's surrounds.backgroundColor governs it.
  ctx.setTransform(devicePxPerDu, 0, 0, devicePxPerDu, 0, 0);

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
