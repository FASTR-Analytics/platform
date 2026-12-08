// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { coreMarkdownToWord } from "./converter.ts";
export type { ConvertMarkdownToWordOptions } from "./converter.ts";
export { markdownToWordWithFigures } from "./markdown_to_word_with_figures.ts";
export type {
  MarkdownToWordWithFiguresConfig,
  WordFigureDrawer,
} from "./markdown_to_word_with_figures.ts";
export { buildWordDocument } from "./word_builder.ts";
export type { WordSpecificConfig } from "./word_specific_config.ts";
export { DEFAULT_WORD_SPECIFIC_CONFIG } from "./word_specific_config.ts";

export {
  lineHeightToWordSpacing,
  pixelsToHalfPoints,
  pixelsToTwips,
  wordHex,
} from "./word_units.ts";

export { wordDocumentToBlob } from "./utils.ts";
