// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// The reference frame width, in design units (DUs). NOT a page default — a page
// sets its own frame (pageWidthDu × pageHeightDu). REFERENCE_WIDTH_DU has two
// roles: (1) the legibility anchor the global type scale is tuned at, and (2) a
// figure's default zoom frame. A DU is 1 / REFERENCE_WIDTH_DU of that reference
// frame.
export const REFERENCE_WIDTH_DU = 1000;

// The font floor of shrink-to-fit outside a page, unless an item's autofit
// names its own. One home for figures and markdown so their floors can't
// drift. Legibility is physical, and only a page has a physical size, so a
// freeform page gives its blocks its own floor (freeform.content.minFontSize);
// this one is no legibility floor.
export const DEFAULT_MIN_FONT_SIZE_DU = 4;

export type SizingMode = "reflow" | "zoom";

// Stage-1 frame. Under reflow a CSS pixel width is the frame's DU width:
// 1 DU is 1 CSS pixel.
export function getFrameWidthDu(
  sizing: SizingMode,
  displayedWidthPx: number,
  zoomFrameWidthDu: number = REFERENCE_WIDTH_DU,
): number {
  return sizing === "zoom" ? zoomFrameWidthDu : displayedWidthPx;
}

// Stage-2 paint. The backing follows the displayed width, never the frame's,
// so a zoom canvas shown wider than its frame keeps one backing pixel per
// device pixel at resolution 1.
export function getScreenCanvasBacking(opts: {
  displayedWidthPx: number;
  devicePixelRatio: number;
  resolution: number;
  frameWidthDu: number;
}): { backingWidthPx: number; devicePxPerDu: number } {
  const backingWidthPx = Math.round(
    opts.displayedWidthPx * opts.devicePixelRatio * opts.resolution,
  );
  return { backingWidthPx, devicePxPerDu: backingWidthPx / opts.frameWidthDu };
}

// File export. A file has no screen, so its output pixel width is its
// backing width, with no device pixel ratio or resolution.
export function getExportDevicePxPerDu(
  outputWidthPx: number,
  frameWidthDu: number = REFERENCE_WIDTH_DU,
): number {
  return outputWidthPx / frameWidthDu;
}
