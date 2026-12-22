// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  FigureRenderer,
  ImageRenderer,
  type ItemLayoutNode,
  type ItemSizeMeasurer,
  MarkdownRenderer,
  type MeasuredItemLayoutNode,
  RectCoordsDims,
  type SizeConstraints,
} from "../../deps.ts";
import {
  isSpacerItem,
  type MeasuredPageContentItem,
  type PageContentItem,
  type PageRenderContext,
} from "../../types.ts";
import { withContentItemFontFloor } from "./font_floor.ts";

// The rect a content item is measured in: the size of its content rect, its
// corner at the origin, so its measure is the same wherever the layout puts it.
export function getItemFrame(contentRcd: RectCoordsDims): RectCoordsDims {
  return new RectCoordsDims([0, 0, contentRcd.w(), contentRcd.h()]);
}

// With the page's font floor, as itemMeasurer measures, so an item is
// measured as the page draws it whether or not its layout carries the floor.
export function measureContentItem(
  src: PageRenderContext,
  node: MeasuredItemLayoutNode<PageContentItem>,
): MeasuredPageContentItem | undefined {
  const item = withContentItemFontFloor(node.data, src.s.content.minFontSize);
  const frame = getItemFrame(node.contentRcd);

  if (MarkdownRenderer.isType(item)) {
    return {
      type: "markdown",
      mMarkdown: MarkdownRenderer.measure(src.rc, frame, item),
    };
  }

  if (FigureRenderer.isType(item)) {
    return {
      type: "figure",
      mFigure: FigureRenderer.measure(src.rc, frame, item),
    };
  }

  if (ImageRenderer.isType(item)) {
    return {
      type: "image",
      mImage: ImageRenderer.measure(src.rc, frame, item),
    };
  }

  if (isSpacerItem(item)) {
    return undefined;
  }

  throw new Error("No measurer for item type");
}

// Measures with the page's font floor, so a layout the optimizer scores from
// the caller's items is measured as the page draws them.
export const itemMeasurer: ItemSizeMeasurer<
  PageRenderContext,
  PageContentItem
> = (
  src,
  node: ItemLayoutNode<PageContentItem>,
  width,
): SizeConstraints => {
  const item = withContentItemFontFloor(node.data, src.s.content.minFontSize);

  if (MarkdownRenderer.isType(item)) {
    return MarkdownRenderer.getIdealHeight(src.rc, width, item);
  }

  if (FigureRenderer.isType(item)) {
    const hc = FigureRenderer.getIdealHeight(src.rc, width, item);
    // Stretch beyond ideal is a page policy, not a figure property. A figure
    // that resists stretching reports a finite maxH (= its ideal); the page
    // grants it up to figureMaxStretch × ideal to fill space. A figure that
    // fills freely reports Infinity and is left uncapped.
    const maxH = Number.isFinite(hc.maxH)
      ? hc.idealH * src.s.content.figureMaxStretch
      : hc.maxH;
    return { ...hc, maxH };
  }

  if (ImageRenderer.isType(item)) {
    return ImageRenderer.getIdealHeight(src.rc, width, item);
  }

  if (isSpacerItem(item)) {
    const minH = item.minH ?? 0;
    const maxH = item.maxH ?? Infinity;
    const idealH = minH;
    return { minH, idealH, maxH, minW: 0, neededScalingToFitWidth: "none" };
  }

  throw new Error("No measurer for item type");
};
