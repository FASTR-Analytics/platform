// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  FigureRenderer,
  ImageRenderer,
  MarkdownRenderer,
  type RectCoordsDims,
  type RenderContext,
} from "../../deps.ts";
import type { MeasuredPageContentItem } from "../../types.ts";

// Clipped always, not where a measure says the item reaches past its rect, so
// that nothing an item paints, a word wider than its column or a figure's ink
// past its rect, ever draws over the item beside it.
export function renderContentItem(
  rc: RenderContext,
  mItem: MeasuredPageContentItem,
  contentRcd: RectCoordsDims,
): void {
  rc.withClip(contentRcd, () => renderItem(rc, mItem));
}

function renderItem(rc: RenderContext, mItem: MeasuredPageContentItem): void {
  switch (mItem.type) {
    case "markdown":
      MarkdownRenderer.render(rc, mItem.mMarkdown);
      return;
    case "figure":
      FigureRenderer.render(rc, mItem.mFigure);
      return;
    case "image":
      ImageRenderer.render(rc, mItem.mImage);
      return;
  }
}
