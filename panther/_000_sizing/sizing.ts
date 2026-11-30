// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type SizingMode = "reflow" | "zoom";

// The width, in design units (DU), of the reference frame. The global type
// scale is tuned for legibility at this width, and a figure's zoom frame is
// this wide unless its holder is given another. It is not a page's width: a
// page sets its own frame (`pageWidthDu`, `pageHeightDu`).
export const REFERENCE_WIDTH_DU = 1000;

// The smallest font size, in DU, that shrink-to-fit reaches outside a page,
// unless an item's autofit sets its own. Figures and markdown share this one
// value so their floors cannot drift apart. It is not a legibility floor:
// legibility depends on physical size, which only a page has, so a freeform
// page gives its blocks its own floor (`freeform.content.minFontSize`).
export const DEFAULT_MIN_FONT_SIZE_DU = 4;

// Under reflow, the frame is as wide in DU as the display is in CSS pixels,
// so 1 DU is 1 CSS pixel.
export function getFrameWidthDu(
  sizing: SizingMode,
  displayedWidthPx: number,
  zoomFrameWidthDu: number = REFERENCE_WIDTH_DU,
): number {
  return sizing === "zoom" ? zoomFrameWidthDu : displayedWidthPx;
}

// The backing follows the displayed width, never the frame's, so a zoom
// canvas shown wider than its frame keeps one backing pixel per device pixel
// at resolution 1.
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

// A file has no screen, so its output pixel width is its backing width, with
// no device pixel ratio or resolution.
export function getExportDevicePxPerDu(
  outputWidthPx: number,
  frameWidthDu: number = REFERENCE_WIDTH_DU,
): number {
  return outputWidthPx / frameWidthDu;
}
