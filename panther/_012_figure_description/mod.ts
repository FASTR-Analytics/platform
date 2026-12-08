// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export {
  describeFigure,
  type FigureDescriptionOptions,
  getFigureAltText,
} from "./describe_figure.ts";
export { describeFigureFit } from "./describe_figure_fit.ts";
export type { FieldCoverage } from "./_internal/coverage.ts";
export {
  figurePartSentences,
  NEED,
  OTHER_AXIS_FITS,
  pageFigureBelowFloorSentences,
} from "./_internal/figure_sentences.ts";
export { excessOf, joinSentences, ptOf, say } from "./_internal/language.ts";
export type { Excess, Format, Words } from "./_internal/language.ts";
