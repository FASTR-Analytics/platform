// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Document,
  getFigureAsDataUrl,
  markdownToWordWithFigures,
  type MarkdownToWordWithFiguresConfig,
  type MeasuredFigure,
} from "./deps.ts";

export type MarkdownToWordDenoConfig = MarkdownToWordWithFiguresConfig;

export function markdownToWordDeno(
  markdown: string,
  config?: MarkdownToWordDenoConfig,
): Promise<
  { document: Document; measuredFigures: Map<string, MeasuredFigure> }
> {
  return markdownToWordWithFigures(markdown, config, getFigureAsDataUrl);
}
