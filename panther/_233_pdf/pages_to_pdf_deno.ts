// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  deduplicateFonts,
  type FontInfo,
  getFontsForPage,
  type jsPDF,
  type PageInputs,
  pagesToPdf,
} from "./deps.ts";
import { createPdfRenderContextWithFontsDeno } from "./utils.ts";

export async function pagesToPdfDeno(
  pages: PageInputs[],
  width: number,
  height: number,
  fonts?: FontInfo[],
): Promise<jsPDF> {
  if (!pages || pages.length === 0) {
    throw new Error("At least one page is required");
  }

  const { pdf, rc } = await createPdfRenderContextWithFontsDeno(
    width,
    height,
    fonts ?? deduplicateFonts(pages.flatMap(getFontsForPage)),
  );

  return pagesToPdf(pdf, rc, pages, width, height);
}
