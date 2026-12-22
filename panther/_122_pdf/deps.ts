// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { Color, getAdjustedColor, getColor } from "../_001_color/mod.ts";
export { cleanFontFamilyForJsPdf, FONT_KERNING } from "../_001_font/mod.ts";
export type { TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  affineRect,
  composeAffines,
  Coordinates,
  getAlignedX,
  getRectAlignmentCoords,
  IDENTITY_AFFINE,
  RectCoordsDims,
} from "../_001_geometry/mod.ts";
export type {
  Affine,
  AlignH,
  AlignV,
  CoordinatesOptions,
  RectCoordsDimsOptions,
} from "../_001_geometry/mod.ts";
export type {
  AreaStyle,
  LineStyle,
  MeasuredText,
  PathSegment,
  PathStyle,
  PointStyle,
  RectStyle,
  RenderContext,
} from "../_001_render_system/mod.ts";
export { CanvasRenderContext, isGfxCanvasImage } from "../_002_canvas/mod.ts";
export { PageRenderer } from "../_121_page/mod.ts";
export type { PageInputs } from "../_121_page/mod.ts";
export type { jsPDF } from "jspdf";
