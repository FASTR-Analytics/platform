// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getFontsForPage, PageRenderer, RectCoordsDims } from "../deps.ts";
import type { CanvasRenderContext, MeasuredPage, PageInputs } from "../deps.ts";
import type { HolderNoticeProps } from "../_holder_notice.tsx";
import {
  type CanvasSurface,
  type CanvasSurfaceConfig,
  createCanvasSurface,
  type Shown,
} from "./canvas_surface.tsx";

// The props that say which page a holder shows, and how it shows it.
export type PageDisplayProps = {
  pageInputs?: PageInputs;
  canvasElementId?: string;
  // The page's DU frame (Stage 1: zoom). The page always lays out zoom, in a
  // frame pageWidthDu wide by pageHeightDu tall: pass both as a matched aspect
  // pair. Use REFERENCE_WIDTH_DU (1000) for the default frame, or widen it for a
  // roomier canvas without retuning styles (this breaks cross-page text
  // consistency by design, see PROTOCOL_ALL_SIZING.md).
  pageWidthDu: number;
  pageHeightDu: number;
  fitWithin?: boolean;
  simpleError?: boolean;
  // The overflow notice is for the page's author, not an audience.
  hideOverflowNotice?: boolean;
  externalError?: string;
  // Sharpness only (Stage 2). 1 = native-crisp on screen. Never changes layout.
  resolution?: number;
  onMeasured?: (measured: MeasuredPage) => void;
};

// `own` is what a page holder adds to showing a page.
export function createPageSurface(
  p: PageDisplayProps,
  own: Pick<
    CanvasSurfaceConfig<PageInputs, MeasuredPage>,
    | "name"
    | "overlay"
    | "onPointer"
    | "cursor"
    | "focusable"
    | "onKeyDown"
    | "FrameBoxContent"
  >,
): CanvasSurface<MeasuredPage> {
  return createCanvasSurface<PageInputs, MeasuredPage>({
    ...own,
    canvasElementId: () => p.canvasElementId,
    sizingPolicy: () => ({
      sizing: "zoom",
      zoomFrameWidthDu: p.pageWidthDu,
      resolution: p.resolution ?? 1,
      frameAspect: p.pageWidthDu / p.pageHeightDu,
      containerFit: p.fitWithin ? "letterbox" : "width",
    }),
    inputs: () => p.externalError ? undefined : p.pageInputs,
    repaintOn: () => [p.pageHeightDu],
    fonts: getFontsForPage,
    measure: (rc, canvasSizing, inputs) =>
      measurePageInFrame(
        rc,
        { w: canvasSizing.frameWidthDu, h: p.pageHeightDu },
        inputs,
      ),
    render: PageRenderer.render,
    onShown: (measured) => p.onMeasured?.(measured),
  });
}

export function getPageNotice(
  p: PageDisplayProps,
  surface: CanvasSurface<MeasuredPage>,
): HolderNoticeProps {
  const message = surface.error();
  const renderError = message === undefined
    ? undefined
    : `Bad chart config: ${message}`;
  const overflow = surface.shown()?.measured.overflow ?? false;
  return {
    error: p.externalError || renderError,
    overflow: overflow && !p.hideOverflowNotice,
    simple: p.simpleError,
  };
}

function measurePageInFrame(
  rc: CanvasRenderContext,
  frame: { w: number; h: number },
  inputs: PageInputs,
): Shown<MeasuredPage> {
  const bounds = new RectCoordsDims([0, 0, frame.w, frame.h]);
  return { measured: PageRenderer.measure(rc, bounds, inputs), frame };
}
