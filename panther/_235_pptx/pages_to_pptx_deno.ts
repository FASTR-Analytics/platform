// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  canvasRenderContextFactory,
  type CreateCanvas,
  createCanvas,
  type PageInputs,
  pagesToPptx,
  PptxGenJS,
  type PptxGenJSInstance,
  RectCoordsDims,
  type SlideExportSizeOptions,
} from "./deps.ts";

const PptxGenJSConstructor = PptxGenJS as unknown as {
  new (): PptxGenJSInstance;
};

export function pagesToPptxDeno(
  pages: PageInputs[],
  opts: SlideExportSizeOptions,
): PptxGenJSInstance {
  if (!pages || pages.length === 0) {
    throw new Error("At least one page is required");
  }

  const createCanvasRenderContext = canvasRenderContextFactory(
    createCanvas as unknown as CreateCanvas,
  );

  const pptx = new PptxGenJSConstructor() as PptxGenJSInstance;
  const { rc } = createCanvasRenderContext(
    new RectCoordsDims([0, 0, 100, 100]),
    1,
  );

  return pagesToPptx(pptx, rc, pages, createCanvasRenderContext, opts);
}
