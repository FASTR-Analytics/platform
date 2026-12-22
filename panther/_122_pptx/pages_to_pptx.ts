// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  buildCanvasRenderContext,
  type CreateCanvas,
  getExportDevicePxPerDu,
  type PageInputs,
  PageRenderer,
  RectCoordsDims,
  type RenderContext,
  type SlideExportSizeOptions,
} from "./deps.ts";
import { pixelsToInches } from "./pptx_units.ts";
import { renderSlide } from "./render_slide.ts";
import type { CreateCanvasRenderContext, PptxGenJSInstance } from "./types.ts";

// Every caller of `pagesToPptx` builds its canvas factory here, so the scene
// rig draws a deck's rasters through the exports' own.
export function canvasRenderContextFactory(
  createCanvas: CreateCanvas,
): CreateCanvasRenderContext {
  return (frame, devicePxPerDu) =>
    buildCanvasRenderContext(createCanvas, frame, devicePxPerDu);
}

export function pagesToPptx(
  pptx: PptxGenJSInstance,
  rc: RenderContext,
  pages: PageInputs[],
  createCanvasRenderContext: CreateCanvasRenderContext,
  opts: SlideExportSizeOptions,
): PptxGenJSInstance {
  if (!pages || pages.length === 0) {
    throw new Error("At least one page is required");
  }

  pptx.defineLayout({
    name: "CUSTOM",
    width: pixelsToInches(opts.pageWidthDu),
    height: pixelsToInches(opts.pageHeightDu),
  });
  pptx.layout = "CUSTOM";

  const bounds = new RectCoordsDims([
    0,
    0,
    opts.pageWidthDu,
    opts.pageHeightDu,
  ]);
  const figureDevicePxPerDu = getExportDevicePxPerDu(
    opts.outputWidthPx,
    opts.pageWidthDu,
  );

  for (const page of pages) {
    renderSlide(
      pptx.addSlide(),
      PageRenderer.measure(rc, bounds, page),
      createCanvasRenderContext,
      figureDevicePxPerDu,
    );
  }

  return pptx;
}
