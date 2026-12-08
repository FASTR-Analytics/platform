// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Document,
  markdownToWordWithFigures,
  type MarkdownToWordWithFiguresConfig,
  type MeasuredFigure,
} from "./deps.ts";
import { getFigureAsDataUrlBrowser } from "./figure_to_image.ts";

export type MarkdownToWordBrowserConfig = MarkdownToWordWithFiguresConfig;

export function markdownToWordBrowser(
  markdown: string,
  config?: MarkdownToWordBrowserConfig,
): Promise<
  { document: Document; measuredFigures: Map<string, MeasuredFigure> }
> {
  return markdownToWordWithFigures(markdown, config, getFigureAsDataUrlBrowser);
}
