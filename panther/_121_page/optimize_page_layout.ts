// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  createCachedMeasurer,
  CustomPageStyle,
  type CustomPageStyleOptions,
  FigureRenderer,
  generateCandidates,
  type ItemLayoutNode,
  type LayoutNode,
  type LayoutStyleConfig,
  type OptimizerConfig,
  pickBestLayout,
  type RectCoordsDims,
  type RenderContext,
  type ScoredLayout,
  scoreLayouts,
} from "./deps.ts";
import { measureContentItems } from "./_internal/freeform/content.ts";
import { measureContentBox } from "./_internal/freeform/content_box.ts";
import { itemMeasurer } from "./_internal/freeform/item_measurer.ts";
import { figureItemsOverflow } from "./_internal/page_overflow.ts";
import { computeSplitBounds } from "./_internal/split_bounds.ts";
import type {
  HeaderFooterInputs,
  PageContentItem,
  PageRenderContext,
} from "./types.ts";

export type OptimizePageLayoutResult = {
  // Its score's overflow also counts its figures' own causes, which no
  // candidate's in scored does.
  best: ScoredLayout<PageContentItem>;
  candidates: LayoutNode<PageContentItem>[];
  scored: ScoredLayout<PageContentItem>[];
};

// Candidates are scored in the box the renderer gives the layout: the split
// and the chrome come off first, through the functions measurePage and
// measureFreeform use, and the chosen layout's figures are measured as the
// page measures them, so best.score.overflow is the flag the measured page
// reports.
export function optimizePageLayout(
  rc: RenderContext,
  bounds: RectCoordsDims,
  itemNodes: ItemLayoutNode<PageContentItem>[],
  chrome: HeaderFooterInputs,
  style?: CustomPageStyleOptions,
  config?: OptimizerConfig,
): OptimizePageLayoutResult {
  const s = new CustomPageStyle(style).getMergedFreeformStyle();

  const pageBounds = s.split.placement === "none"
    ? bounds
    : computeSplitBounds(bounds, s.split).contentBounds;
  const box = measureContentBox(rc, pageBounds, chrome, s);
  const chromeOverflows = box.overflowCauses.length > 0;

  const layoutStyle: LayoutStyleConfig = {
    gapX: s.content.gapX,
    gapY: s.content.gapY,
    containerDefaults: s.layoutContainers,
    alreadyScaledValue: s.alreadyScaledValue,
  };

  const cachedMeasurer = createCachedMeasurer(itemMeasurer);
  const candidates = generateCandidates(itemNodes, config);
  // A header or footer that overflows overflows every candidate alike.
  const scored = scoreLayouts(
    { rc, s },
    candidates,
    box.rcdContentInner,
    layoutStyle,
    cachedMeasurer,
  ).map((c): ScoredLayout<PageContentItem> =>
    chromeOverflows ? { ...c, score: { ...c.score, overflow: 1 } } : c
  );
  const best = withFigureOverflow({ rc, s }, pickBestLayout(scored));
  return { best, candidates, scored };
}

// A figure's floor is the layout's minimum for it, so the layout's cause
// states it, never the figure's own floor cause. A figure's other causes are
// ones its size constraints do not hold: an annotation padded past its rect,
// in every arrangement, and, in the rect a candidate gives it, a pie past its
// slot, a map past its sub-chart or a figure a diagram embeds below its floor.
// The candidates are ranked from their items' size constraints alone, so only
// the chosen layout's figures are measured, once, into the rects it gives
// them, and a cause of theirs marks that layout as overflowing without another
// being sought.
function withFigureOverflow(
  src: PageRenderContext,
  best: ScoredLayout<PageContentItem>,
): ScoredLayout<PageContentItem> {
  if (best.score.overflow === 1) return best;
  const mFigures = measureContentItems(
    src,
    best.measured,
    FigureRenderer.isType,
  );
  return figureItemsOverflow(mFigures).length > 0
    ? { ...best, score: { ...best.score, overflow: 1 } }
    : best;
}
