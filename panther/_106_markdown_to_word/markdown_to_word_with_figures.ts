// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type ConvertMarkdownToWordOptions,
  coreMarkdownToWord,
} from "./converter.ts";
import {
  type Document,
  type FigureInputs,
  type FigureMap,
  getFigureAltText,
  type ImageMap,
  type MeasuredFigure,
  t3,
} from "./deps.ts";
import { DEFAULT_WORD_SPECIFIC_CONFIG } from "./word_specific_config.ts";

export type WordFigureDrawer = (
  inputs: FigureInputs,
  outputWidthPx: number,
) => Promise<
  { dataUrl: string; width: number; height: number; measured: MeasuredFigure }
>;

export type MarkdownToWordWithFiguresConfig = ConvertMarkdownToWordOptions & {
  figures?: FigureMap;
};

const FIGURE_DPI = 150;

export async function markdownToWordWithFigures(
  markdown: string,
  config: MarkdownToWordWithFiguresConfig | undefined,
  drawFigure: WordFigureDrawer,
): Promise<
  { document: Document; measuredFigures: Map<string, MeasuredFigure> }
> {
  const images: ImageMap = new Map(config?.images ?? []);
  const measuredFigures = new Map<string, MeasuredFigure>();
  const maxWidthInches = config?.wordConfig?.image?.maxWidthInches ??
    DEFAULT_WORD_SPECIFIC_CONFIG.image?.maxWidthInches ??
    6.9;
  const figureWidthPx = Math.round(maxWidthInches * FIGURE_DPI);

  for (const [key, inputs] of config?.figures ?? []) {
    const altText = t3(getFigureAltText(inputs));
    const { measured, ...image } = await drawFigure(inputs, figureWidthPx);
    images.set(key, { ...image, altText });
    measuredFigures.set(key, measured);
  }

  return {
    document: coreMarkdownToWord(markdown, {
      style: config?.style,
      wordConfig: config?.wordConfig,
      images,
      pageBreakRules: config?.pageBreakRules,
    }),
    measuredFigures,
  };
}
