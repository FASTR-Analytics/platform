// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { RectCoordsDims } from "../_001_geometry/mod.ts";
export type { CreateCanvas } from "../_002_canvas/mod.ts";
export type { PageInputs, SlideExportSizeOptions } from "../_121_page/mod.ts";
export {
  canvasRenderContextFactory,
  pagesToPptx,
  pixelsToInches,
  PptxGenJS,
} from "../_122_pptx/mod.ts";
export type { PptxGenJSInstance } from "../_122_pptx/mod.ts";
export { defaultTempManager } from "../_231_temp/mod.ts";
export { pagesToPdfDeno, savePdf } from "../_233_pdf/mod.ts";
export { createCanvas } from "@gfx/canvas";
export { join } from "@std/path";
