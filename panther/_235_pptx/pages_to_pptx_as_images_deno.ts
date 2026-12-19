// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  defaultTempManager,
  join,
  type PageInputs,
  pagesToPdfDeno,
  pixelsToInches,
  type PptxGenJSInstance,
  savePdf,
  type SlideExportSizeOptions,
} from "./deps.ts";
import { buildPptxAsImagesFromPdf } from "./pdf_to_pptx_as_images_deno.ts";

export async function pagesToPptxAsImagesDeno(
  pages: PageInputs[],
  opts: SlideExportSizeOptions,
): Promise<PptxGenJSInstance> {
  if (!pages || pages.length === 0) {
    throw new Error("At least one page is required");
  }

  const tempDir = await defaultTempManager.createTempDir({
    prefix: "pptx-pdf-",
  });

  try {
    const pdfPath = join(tempDir, "source.pdf");
    const pdf = await pagesToPdfDeno(
      pages,
      opts.pageWidthDu,
      opts.pageHeightDu,
    );
    savePdf(pdfPath, pdf);

    return await buildPptxAsImagesFromPdf(
      pdfPath,
      opts.outputWidthPx,
      pixelsToInches(opts.pageWidthDu),
      pixelsToInches(opts.pageHeightDu),
    );
  } finally {
    await defaultTempManager.cleanup(tempDir);
  }
}
