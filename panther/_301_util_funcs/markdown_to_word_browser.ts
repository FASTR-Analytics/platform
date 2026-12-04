// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  coreMarkdownToWord,
  type CustomMarkdownStyleOptions,
  DEFAULT_WORD_SPECIFIC_CONFIG,
  type Document,
  type FigureMap,
  type ImageMap,
  type MeasuredFigure,
  type WordSpecificConfig,
} from "./deps.ts";
import { getFigureAsDataUrlBrowser } from "./figure_to_image.ts";

export type MarkdownToWordBrowserConfig = {
  style?: CustomMarkdownStyleOptions;
  wordConfig?: WordSpecificConfig;
  images?: ImageMap;
  figures?: FigureMap;
  pageBreakRules?: {
    h1AlwaysNewPage?: boolean;
    h2AlwaysNewPage?: boolean;
    h3AlwaysNewPage?: boolean;
  };
};

const DEFAULT_FIGURE_DPI = 150;

export async function markdownToWordBrowser(
  markdown: string,
  config?: MarkdownToWordBrowserConfig,
): Promise<
  { document: Document; measuredFigures: Map<string, MeasuredFigure> }
> {
  const mergedImages: ImageMap = new Map(config?.images ?? []);
  const measuredFigures = new Map<string, MeasuredFigure>();

  if (config?.figures) {
    const maxWidthInches = config?.wordConfig?.image?.maxWidthInches ??
      DEFAULT_WORD_SPECIFIC_CONFIG.image?.maxWidthInches ??
      6.9;
    const figureWidthPx = Math.round(maxWidthInches * DEFAULT_FIGURE_DPI);

    for (const [key, figureInputs] of config.figures) {
      const { measured, ...image } = await getFigureAsDataUrlBrowser(
        figureInputs,
        figureWidthPx,
      );
      mergedImages.set(key, image);
      measuredFigures.set(key, measured);
    }
  }

  return {
    document: coreMarkdownToWord(markdown, {
      style: config?.style,
      wordConfig: config?.wordConfig,
      images: mergedImages.size > 0 ? mergedImages : undefined,
      pageBreakRules: config?.pageBreakRules,
    }),
    measuredFigures,
  };
}
