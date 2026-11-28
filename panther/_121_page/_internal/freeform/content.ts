// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  createCachedMeasurer,
  type LayoutGap,
  type LayoutNodeId,
  type LayoutOverflowCause,
  type LayoutStyleConfig,
  type MeasuredLayoutNode,
  measureLayout,
  type MergedFreeformStyle,
  type RectCoordsDims,
  renderContainerStyle,
  type RenderContext,
  walkLayout,
} from "../../deps.ts";
import { withPageFontFloor } from "./font_floor.ts";
import { itemMeasurer, measureContentItem } from "./item_measurer.ts";
import { renderContentItem } from "./item_renderer.ts";
import type {
  FreeformPageInputs,
  MeasuredPageContentItem,
  PageContentItem,
  PageRenderContext,
} from "../../types.ts";

export type MeasuredContent = {
  mLayout: MeasuredLayoutNode<PageContentItem>;
  mItems: Map<LayoutNodeId, MeasuredPageContentItem>;
  overflowCauses: LayoutOverflowCause[];
  gaps: LayoutGap[];
};

export function measureContent(
  rc: RenderContext,
  rcdContentInner: RectCoordsDims,
  inputs: FreeformPageInputs,
  s: MergedFreeformStyle,
): MeasuredContent {
  const layoutStyle: LayoutStyleConfig = {
    gapX: s.content.gapX,
    gapY: s.content.gapY,
    containerDefaults: s.layoutContainers,
    alreadyScaledValue: s.alreadyScaledValue,
  };

  // The measured layout's items carry the floor, so an item's inputs, read
  // from the layout, are the ones its measure was made from.
  const result = measureLayout(
    { rc, s },
    withPageFontFloor(inputs.content, s.content.minFontSize),
    rcdContentInner,
    layoutStyle,
    createCachedMeasurer(itemMeasurer),
  );

  return {
    mLayout: result.measured,
    mItems: measureContentItems({ rc, s }, result.measured),
    overflowCauses: result.overflowCauses,
    gaps: result.gaps,
  };
}

export function measureContentItems(
  src: PageRenderContext,
  mLayout: MeasuredLayoutNode<PageContentItem>,
  include: (item: PageContentItem) => boolean = () => true,
): Map<LayoutNodeId, MeasuredPageContentItem> {
  const mItems = new Map<LayoutNodeId, MeasuredPageContentItem>();
  walkLayout(mLayout, (node) => {
    if (node.type !== "item" || !include(node.data)) return;
    const mItem = measureContentItem(src, node);
    if (mItem) mItems.set(node.id, mItem);
  });
  return mItems;
}

export function renderContent(
  rc: RenderContext,
  mLayout: MeasuredLayoutNode<PageContentItem>,
  mItems: Map<LayoutNodeId, MeasuredPageContentItem>,
): void {
  walkLayout(mLayout, (node) => {
    renderContainerStyle(rc, node);
    if (node.type !== "item") return;
    const mItem = mItems.get(node.id);
    if (mItem) renderContentItem(rc, mItem, node.contentRcd);
  });
}
