// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// Main exports - simplified API surface
export {
  type ExportSizeOptions,
  getFigureAsCanvas,
  getFigureAsDataUrl,
  writeFigure,
  writeFigures,
} from "./write_figure.ts";
export { measureFigureInFrameDeno } from "./measure_figure.ts";
export { writeSlide, writeSlides } from "./write_slide.ts";
export {
  getFigureAsToolImageDeno,
  getPageAsToolImageDeno,
} from "./tool_image.ts";
export {
  type SequenceExportOptions,
  type TimedFrame,
  writeSequenceFrames,
} from "./write_sequence.ts";

// Utility exports for advanced usage
export { createCanvasRenderContext, writeCanvas } from "./utils.ts";
export {
  registerFontsWithSkiaIfNeeded,
  registerFontWithSkiaIfNeeded,
  registerGlobalFontsWithSkia,
} from "./register_font.ts";
export { loadImage } from "./load_image.ts";

// Error types for better error handling
export {
  CanvasCreationError,
  FileWriteError,
  InvalidDimensionsError,
} from "./errors.ts";
