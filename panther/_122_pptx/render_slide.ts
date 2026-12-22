// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Affine,
  affineRect,
  assertNever,
  getFigureAltText,
  isSubScene,
  LAYOUT_NODE_ITEM_KEY,
  type MeasuredPage,
  type MeasuredPageContentItem,
  RectCoordsDims,
  renderScene,
  type SubScene,
  t3,
} from "./deps.ts";
import {
  addImageToSlide,
  addPagePrimitiveToSlide,
} from "./page_primitives_to_pptx.ts";
import { rcdToSlidePosition } from "./pptx_units.ts";
import { addMeasuredMarkdownToSlide } from "./text_to_pptx.ts";
import type { CreateCanvasRenderContext, PptxSlide } from "./types.ts";

export function renderSlide(
  slide: PptxSlide,
  measured: MeasuredPage,
  createCanvasRenderContext: CreateCanvasRenderContext,
  figureDevicePxPerDu: number,
): void {
  const { frame, elements } = measured.scene;
  for (const el of elements) {
    if (!isSubScene(el)) {
      addPagePrimitiveToSlide(slide, el, frame.w, createCanvasRenderContext);
      continue;
    }
    const mItem = getMeasuredItem(measured, el);
    if (mItem) {
      addContentItem(
        slide,
        mItem,
        el.affine,
        createCanvasRenderContext,
        figureDevicePxPerDu,
      );
    }
  }
}

// Undefined for a spacer, which has no measure.
function getMeasuredItem(
  measured: MeasuredPage,
  { key, item }: SubScene,
): MeasuredPageContentItem | undefined {
  const nodeId = item?.[LAYOUT_NODE_ITEM_KEY];
  if (measured.type !== "freeform" || nodeId === undefined) {
    throw new Error(`Not a content item of a ${measured.type} page: ${key}`);
  }
  return measured.mItems.get(nodeId);
}

// An item is measured in a frame of its own, which `affine` places on the
// slide.
function addContentItem(
  slide: PptxSlide,
  mItem: MeasuredPageContentItem,
  affine: Affine,
  createCanvasRenderContext: CreateCanvasRenderContext,
  figureDevicePxPerDu: number,
): void {
  switch (mItem.type) {
    case "markdown":
      addMeasuredMarkdownToSlide(slide, mItem.mMarkdown, affine);
      return;
    // Rasterised at the export's output pixel width, on a canvas whose edges
    // are the figure's frame.
    case "figure": {
      const { scene, inputs } = mItem.mFigure;
      const frame = new RectCoordsDims(scene.frame);
      const { canvas, rc } = createCanvasRenderContext(
        frame,
        figureDevicePxPerDu,
      );
      renderScene(rc, scene);
      slide.addImage({
        data: canvas.toDataURL("png"),
        ...rcdToSlidePosition(affineRect(affine, frame)),
        altText: t3(getFigureAltText(inputs)),
      });
      return;
    }
    case "image":
      addImageToSlide(
        slide,
        mItem.mImage.inputs.image,
        affineRect(affine, mItem.mImage.bounds),
        mItem.mImage.sourceRcd,
        createCanvasRenderContext,
      );
      return;
    default:
      return assertNever(mItem);
  }
}
